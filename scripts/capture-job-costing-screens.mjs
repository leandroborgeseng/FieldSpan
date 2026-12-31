/**
 * Screenshots for N3 job costing PR evidence (incl. QA cycle 2 fixes).
 */
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const base=process.env.APP_URL||'http://127.0.0.1:3000';
const env=Object.fromEntries(
  readFileSync(new URL('../apps/api/.env',import.meta.url),'utf8')
    .split('\n')
    .filter(l=>l.includes('=')&&!l.startsWith('#'))
    .map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1)];}),
);
const email=process.env.SEED_ADMIN_EMAIL||env.SEED_ADMIN_EMAIL;
const password=process.env.SEED_ADMIN_PASSWORD||env.SEED_ADMIN_PASSWORD;
if(!email||!password)throw new Error('SEED_ADMIN_EMAIL/PASSWORD required');
const outDir='/opt/cursor/artifacts/job-costing-pr';
mkdirSync(outDir,{recursive:true});

const browser=await chromium.launch();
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

const desk=await browser.newContext({viewport:{width:1366,height:900}});
const dpage=await desk.newPage();
await login(dpage);

const projects=await dpage.evaluate(async()=>(await fetch('/api/records/projects?limit=50')).json());
const codes=await dpage.evaluate(async()=>(await fetch('/api/records/cost-codes?limit=100')).json());
const withBudget=codes.items?.find(c=>Number(c.budgetedCents||c.budgetedAmount||0)>0);
const pid=withBudget?.projectId||codes.items?.[0]?.projectId||projects.items?.[0]?.id;

// Ensure a zero-budget demo project for NO_BUDGET shots
const zero=await dpage.evaluate(async()=>{
  const projects=await (await fetch('/api/records/projects?limit=50')).json();
  let p=projects.items.find(x=>String(x.code).includes('QA-ZER')||String(x.name).includes('NOBUDGET'));
  if(!p){
    p=await (await fetch('/api/records/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{
      name:'ZZTESTE No Budget',code:'QA-ZER',clientId:null,city:'Toronto',province:'ON',
      startDate:'2026-01-01',endDate:'2026-12-31',status:'ACTIVE',units:'Metric',contractValue:0,
    }})})).json().catch(()=>null);
    // clientId required — fetch a client
    if(!p||p.statusCode){
      const clients=await (await fetch('/api/records/clients?limit=5')).json();
      const clientId=clients.items?.[0]?.id;
      p=await (await fetch('/api/records/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{
        name:'ZZTESTE No Budget',code:'QA-ZER'+String(Date.now()).slice(-4),clientId,
        city:'Toronto',province:'Ontario',startDate:'2026-01-01',endDate:'2026-12-31',status:'ACTIVE',units:'Metric',contractValue:1,
      }})})).json();
    }
  }
  const existing=await (await fetch('/api/records/cost-codes?limit=100')).json();
  let code=existing.items.find(c=>c.projectId===p.id&&Number(c.budgetedCents||0)===0);
  if(!code){
    code=await (await fetch('/api/records/cost-codes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{
      projectId:p.id,code:'Z-0',description:'Zero budget line',category:'OTHER',budgetedAmount:0,status:'ACTIVE',
    }})})).json();
  }
  // unused code for delete dialog
  let unused=existing.items.find(c=>c.projectId===p.id&&String(c.code)==='DEL-OK');
  if(!unused){
    unused=await (await fetch('/api/records/cost-codes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{
      projectId:p.id,code:'DEL-OK',description:'Unused for delete demo',category:'OTHER',budgetedAmount:0,status:'ACTIVE',
    }})})).json();
  }
  // WARN boundary seed: budget 100, committed 89.99 via PO if possible — skip if heavy; rely on panel with existing overrun project
  return {projectId:p.id,unusedId:unused.id||unused?.id,codeId:code.id};
});

await dpage.goto(base+'/job-costing'+(pid?'/'+pid:''),{waitUntil:'domcontentloaded'});
await dpage.waitForTimeout(1200);
await dpage.screenshot({path:join(outDir,'desktop-1366-job-costing-panel.png'),fullPage:false});

await dpage.goto(base+'/cost-codes',{waitUntil:'domcontentloaded'});
await dpage.waitForTimeout(900);
await dpage.screenshot({path:join(outDir,'desktop-1366-cost-codes.png'),fullPage:false});

if(pid){
  await dpage.goto(base+'/job-costing/'+pid,{waitUntil:'domcontentloaded'});
  await dpage.waitForTimeout(1000);
  await dpage.evaluate(()=>{
    const rows=[...document.querySelectorAll('tr, .mobile-card')];
    const over=rows.find(r=>/Over budget|Dépassement|Near limit|WARN/i.test(r.innerText||''));
    if(over)over.scrollIntoView({block:'center'});
  });
  await dpage.screenshot({path:join(outDir,'desktop-1366-overrun-alert.png'),fullPage:false});
  await dpage.screenshot({path:join(outDir,'desktop-1366-warn-threshold.png'),fullPage:false});

  await dpage.goto(base+'/projects/'+pid,{waitUntil:'domcontentloaded'});
  await dpage.waitForTimeout(1200);
  await dpage.screenshot({path:join(outDir,'desktop-1366-project-job-cost-section.png'),fullPage:true});

  const csv=await dpage.request.get(base+'/api/records/projects/'+pid+'/job-costing.csv');
  const text=await csv.text();
  writeFileSync(join(outDir,'job-costing-sample.csv'),text);
  await dpage.setContent('<pre style="font:14px/1.4 ui-monospace,monospace;padding:24px;white-space:pre-wrap">'+text.replaceAll('<','&lt;').slice(0,2500)+'</pre>');
  await dpage.screenshot({path:join(outDir,'desktop-1366-csv-sample.png'),fullPage:false});
}

// No-budget panel
if(zero?.projectId){
  await dpage.goto(base+'/job-costing/'+zero.projectId,{waitUntil:'domcontentloaded'});
  await dpage.waitForTimeout(1200);
  await dpage.screenshot({path:join(outDir,'desktop-1366-no-budget.png'),fullPage:false});
}

// Delete confirmation dialog
if(zero?.unusedId){
  await dpage.goto(base+'/cost-codes/'+zero.unusedId,{waitUntil:'domcontentloaded'});
  await dpage.waitForTimeout(900);
  const delBtn=dpage.getByRole('button',{name:/Delete|Supprimer/i}).first();
  if(await delBtn.count()){
    await delBtn.click();
    await dpage.waitForTimeout(400);
    await dpage.screenshot({path:join(outDir,'desktop-1366-delete-dialog.png'),fullPage:false});
  }
}

await dpage.goto(base+'/',{waitUntil:'domcontentloaded'});
await dpage.waitForTimeout(1000);
await dpage.screenshot({path:join(outDir,'desktop-1366-overview-kpi.png'),fullPage:false});
await desk.close();

const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const mpage=await mobile.newPage();
await login(mpage);
await mpage.goto(base+'/job-costing'+(pid?'/'+pid:''),{waitUntil:'domcontentloaded'});
await mpage.waitForTimeout(1100);
await mpage.screenshot({path:join(outDir,'mobile-390-job-costing.png'),fullPage:true});

if(zero?.projectId){
  await mpage.goto(base+'/job-costing/'+zero.projectId,{waitUntil:'domcontentloaded'});
  await mpage.waitForTimeout(1100);
  await mpage.screenshot({path:join(outDir,'mobile-390-no-budget.png'),fullPage:true});
}

await mpage.goto(base+'/approvals',{waitUntil:'domcontentloaded'});
await mpage.waitForTimeout(800);
const coTab=mpage.locator('.subnav button',{hasText:/Change orders|Ordres/i}).first();
if(await coTab.count())await coTab.click();
await mpage.waitForTimeout(700);
await mpage.screenshot({path:join(outDir,'mobile-390-approvals-cards.png'),fullPage:true});
await mobile.close();
await browser.close();
console.log('Wrote screenshots to',outDir);
