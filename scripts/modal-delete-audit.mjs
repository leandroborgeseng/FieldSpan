/**
 * B4: ConfirmDeleteModal footer buttons visible & tappable on mobile.
 * Usage: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... node scripts/modal-delete-audit.mjs
 * Checks 390px + 430px on Chromium and WebKit.
 */
import {chromium,webkit} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const base=process.env.APP_URL||'http://127.0.0.1:3000';
const env=Object.fromEntries(
  readFileSync(new URL('../apps/api/.env',import.meta.url),'utf8')
    .split('\n')
    .filter(l=>l.includes('=')&&!l.startsWith('#'))
    .map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,'')];}),
);
const email=process.env.SEED_ADMIN_EMAIL||env.SEED_ADMIN_EMAIL;
const password=process.env.SEED_ADMIN_PASSWORD||env.SEED_ADMIN_PASSWORD;
if(!email||!password)throw new Error('SEED_ADMIN_EMAIL/PASSWORD required');

const outDir='/opt/cursor/artifacts';
mkdirSync(outDir,{recursive:true});
const shotDir=join(outDir,'job-costing-pr');
mkdirSync(shotDir,{recursive:true});

const engines=[
  {name:'chromium',launcher:chromium},
  {name:'webkit',launcher:webkit},
];
const viewports=[{w:390,h:844},{w:430,h:932}];
const report={ok:true,checks:[],shots:[]};

async function login(page){
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('input[type=email], .app-shell',{timeout:30000});
  if(await page.locator('input[type=email]').count()){
    await page.fill('input[type=email]',email);
    await page.fill('input[type=password]',password);
    await page.click('button[type=submit]');
  }
  await page.waitForSelector('.app-shell',{timeout:30000});
}

async function ensureUnusedCostCode(page){
  return page.evaluate(async()=>{
    const projects=await (await fetch('/api/records/projects?limit=5')).json();
    const projectId=projects.items?.[0]?.id;
    if(!projectId)throw new Error('No project');
    const stamp=String(Date.now()).slice(-5);
    const unused=await (await fetch('/api/records/cost-codes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{
      projectId,code:'MD'+stamp,description:'Modal delete unused',category:'OTHER',budgetedAmount:0,status:'ACTIVE',
    }})})).json();
    const keep=await (await fetch('/api/records/cost-codes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{
      projectId,code:'MC'+stamp,description:'Modal cancel keep',category:'OTHER',budgetedAmount:0,status:'ACTIVE',
    }})})).json();
    if(!unused.id||!keep.id)throw new Error(JSON.stringify({unused,keep}));
    return {unusedId:unused.id,keepId:keep.id,projectId};
  });
}

function measureButtons(page){
  return page.evaluate(()=>{
    const dialog=document.querySelector('.modal-card[role=dialog]');
    if(!dialog)return {ok:false,reason:'no-dialog'};
    const footer=dialog.querySelector('.modal-footer');
    if(!footer)return {ok:false,reason:'no-modal-footer'};
    const footerStyle=getComputedStyle(footer);
    const buttons=[...footer.querySelectorAll('button,.button')].map(el=>{
      const r=el.getBoundingClientRect();
      const style=getComputedStyle(el);
      return {
        text:(el.innerText||'').trim().slice(0,40),
        w:Math.round(r.width),
        h:Math.round(r.height),
        display:style.display,
        visibility:style.visibility,
        ok:r.width>0&&r.height>=44&&style.display!=='none'&&style.visibility!=='hidden',
      };
    });
    return {
      ok:footerStyle.display!=='none'&&buttons.length>=2&&buttons.every(b=>b.ok),
      footerDisplay:footerStyle.display,
      buttons,
    };
  });
}

async function formFooterHidden(page){
  // On a record editor with form-footer + sticky-form-actions, mobile hides .form-footer.
  return page.evaluate(()=>{
    const ff=[...document.querySelectorAll('.form-footer')];
    if(!ff.length)return {ok:false,reason:'no-form-footer'};
    const styles=ff.map(el=>{
      const s=getComputedStyle(el);
      return {display:s.display,visibility:s.visibility};
    });
    // At ≤1023px the stylesheet sets .form-footer{display:none}
    const hidden=styles.every(s=>s.display==='none');
    return {ok:hidden,styles};
  });
}

for(const engine of engines){
  for(const vp of viewports){
    const browser=await engine.launcher.launch();
    const context=await browser.newContext({
      viewport:{width:vp.w,height:vp.h},
      isMobile:true,
      hasTouch:true,
      deviceScaleFactor:2,
    });
    const page=await context.newPage();
    await login(page);
    const ids=await ensureUnusedCostCode(page);

    // Open unused code → Delete dialog
    await page.goto(base+'/cost-codes/'+ids.unusedId,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.app-shell',{timeout:30000});
    await page.waitForTimeout(900);
    // Confirm form-footer stays hidden on the editor itself
    const ff=await formFooterHidden(page);
    report.checks.push({engine:engine.name,vp:vp.w,check:'form-footer-hidden',ok:ff.ok,detail:ff});
    if(!ff.ok)report.ok=false;

    const openDelete=page.getByRole('button',{name:/Delete|Supprimer|Excluir|Eliminar/i}).filter({hasNotText:/cost code|code de coût|centro de custo|código de costo/i}).first();
    await openDelete.scrollIntoViewIfNeeded();
    await openDelete.click({timeout:15000});
    await page.waitForSelector('.modal-card[role=dialog] .modal-footer',{timeout:10000});
    await page.waitForTimeout(300);
    const measured=await measureButtons(page);
    report.checks.push({engine:engine.name,vp:vp.w,check:'delete-dialog-buttons',ok:measured.ok,detail:measured});
    if(!measured.ok)report.ok=false;

    const shot=join(shotDir,`mobile-${vp.w}-delete-dialog-${engine.name}.png`);
    await page.screenshot({path:shot,fullPage:false});
    report.shots.push(shot);

    // Cancel keeps the record (modal Cancel, not the hidden form-footer Cancel)
    await page.locator('.modal-footer').getByRole('button',{name:/Cancel|Annuler/i}).click();
    await page.waitForTimeout(400);
    const stillThere=await page.evaluate(async(id)=>{
      const r=await fetch('/api/records/cost-codes/'+id);
      return r.ok;
    },ids.unusedId);
    report.checks.push({engine:engine.name,vp:vp.w,check:'cancel-keeps-record',ok:stillThere});
    if(!stillThere)report.ok=false;

    // Re-open and Delete
    await openDelete.scrollIntoViewIfNeeded();
    await openDelete.click({timeout:15000});
    await page.waitForSelector('.modal-card[role=dialog] .modal-footer',{timeout:10000});
    await page.locator('.modal-footer').getByRole('button',{name:/Delete|Supprimer|Excluir|Eliminar/i}).click();
    await page.waitForTimeout(900);
    const gone=await page.evaluate(async(id)=>{
      const r=await fetch('/api/records/cost-codes/'+id);
      return r.status===404;
    },ids.unusedId);
    report.checks.push({engine:engine.name,vp:vp.w,check:'delete-removes-unused',ok:gone});
    if(!gone)report.ok=false;

    // Keep-id still exists (sanity) via cancel path earlier on keepId — verify keep untouched
    const keepOk=await page.evaluate(async(id)=>{
      const r=await fetch('/api/records/cost-codes/'+id);
      return r.ok;
    },ids.keepId);
    report.checks.push({engine:engine.name,vp:vp.w,check:'sibling-untouched',ok:keepOk});
    if(!keepOk)report.ok=false;

    // Cancel path dedicated: open keep → Cancel → still exists
    await page.goto(base+'/cost-codes/'+ids.keepId,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.app-shell',{timeout:30000});
    await page.waitForTimeout(700);
    const openKeep=page.getByRole('button',{name:/Delete|Supprimer|Excluir|Eliminar/i}).filter({hasNotText:/cost code|code de coût|centro de custo|código de costo/i}).first();
    await openKeep.scrollIntoViewIfNeeded();
    await openKeep.click({timeout:15000});
    await page.waitForSelector('.modal-card[role=dialog] .modal-footer',{timeout:10000});
    await page.locator('.modal-footer').getByRole('button',{name:/Cancel|Annuler/i}).click();
    await page.waitForTimeout(400);
    const keepAfterCancel=await page.evaluate(async(id)=>{
      const r=await fetch('/api/records/cost-codes/'+id);
      return r.ok;
    },ids.keepId);
    report.checks.push({engine:engine.name,vp:vp.w,check:'cancel-keeps-keepId',ok:keepAfterCancel});
    if(!keepAfterCancel)report.ok=false;

    await browser.close();
  }
}

const out=join(outDir,'modal-delete-audit.json');
writeFileSync(out,JSON.stringify(report,null,2));
console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,fails:report.checks.filter(c=>!c.ok).length,out},null,2));
if(!report.ok)process.exitCode=1;
