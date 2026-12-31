/**
 * Desktop redesign acceptance probes (FS-D criteria that can be automated).
 * Viewports: 1366×768 and 1920×1080 (Chromium). Sticky/thead use B1 scroller model.
 * Usage: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... node scripts/desktop-redesign-audit.mjs
 */
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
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
const outDir=join('/opt/cursor/artifacts','desktop-redesign-audit');
mkdirSync(outDir,{recursive:true});

const viewports=[
  {name:'1366',width:1366,height:768},
  {name:'1920',width:1920,height:1080},
];

async function login(page){
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('input[type=email], .app-shell',{timeout:20000});
  if(await page.locator('input[type=email]').count()){
    await page.fill('input[type=email]',email);
    await page.fill('input[type=password]',password);
    await page.click('button[type=submit]');
  }
  await page.waitForSelector('.app-shell',{timeout:20000});
  if(process.env.FS_LOCALE){
    await page.evaluate(async loc=>{
      localStorage.setItem('fs-locale',loc);
      try{await fetch('/api/auth/locale',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({locale:loc})});}catch{}
    },process.env.FS_LOCALE);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForTimeout(400);
  }
}

async function contrastSample(page){
  return page.evaluate(()=>{
    const th=document.querySelector('.desktop-only-table thead th, thead th');
    const link=document.querySelector('.record-link');
    const parse=c=>{
      const m=c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);if(!m)return null;
      return [Number(m[1]),Number(m[2]),Number(m[3])];
    };
    const lum=([r,g,b])=>{
      const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);};
      return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);
    };
    const ratio=(fg,bg)=>{
      const L1=lum(fg),L2=lum(bg);const a=Math.max(L1,L2),b=Math.min(L1,L2);return (a+0.05)/(b+0.05);
    };
    const thColor=th?parse(getComputedStyle(th).color):null;
    const thBg=th?parse(getComputedStyle(th).backgroundColor)||[244,247,250]:null;
    const linkColor=link?parse(getComputedStyle(link).color):null;
    const linkBg=[255,255,255];
    return {
      thRatio:thColor&&thBg?Number(ratio(thColor,thBg).toFixed(2)):null,
      linkRatio:linkColor?Number(ratio(linkColor,linkBg).toFixed(2)):null,
    };
  });
}

async function growTable(page){
  await page.evaluate(()=>{
    const tbody=document.querySelector('.desktop-only-table tbody, .table-scroll tbody, tbody');
    if(!tbody)return;
    const cols=tbody.querySelector('tr')?.children.length||5;
    for(let i=0;i<80;i++){
      const tr=document.createElement('tr');
      for(let c=0;c<cols;c++){
        const td=document.createElement('td');
        td.textContent=c===0?`Wide label ${i} `.repeat(4):`cell ${i}-${c}`;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
  });
}

const browser=await chromium.launch();
const report={ok:true,viewports:{},checks:{}};
try{
  for(const vp of viewports){
    const context=await browser.newContext({viewport:{width:vp.width,height:vp.height},serviceWorkers:'block'});
    const page=await context.newPage();
    page.setDefaultTimeout(25000);
    await login(page);

    // FS-D-1 board grid
    await page.goto(base+'/board',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.board-column',{timeout:20000});
    await page.waitForTimeout(500);
    const board=await page.evaluate(()=>{
      const cols=[...document.querySelectorAll('.board-column')].map(el=>{
        const r=el.getBoundingClientRect();
        return {top:Math.round(r.top),width:Math.round(r.width)};
      });
      const boardEl=document.querySelector('.desktop-board');
      const sameTop=cols.length===4&&cols.every(c=>Math.abs(c.top-cols[0].top)<=2);
      return {display:boardEl?getComputedStyle(boardEl).display:'missing',sameTop,ok:sameTop&&getComputedStyle(boardEl).display==='grid'};
    });
    await page.screenshot({path:join(outDir,`board-${vp.name}.png`)});

    // FS-D-2 page chrome sticky + FS-D-3 thead sticky inside B1 scroller
    await page.goto(base+'/timesheets',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.data-table, table',{timeout:20000});
    await page.waitForTimeout(600);
    await growTable(page);

    // page-level sticky (sidebar/topbar)
    await page.evaluate(()=>window.scrollTo(0,Math.min(1500,document.documentElement.scrollHeight)));
    await page.waitForTimeout(250);
    const pageSticky=await page.evaluate(()=>{
      const sidebar=document.querySelector('.sidebar')?.getBoundingClientRect();
      const topbar=document.querySelector('.topbar')?.getBoundingClientRect();
      return {
        sidebarTop:Math.round(sidebar?.top??999),
        topbarTop:Math.round(topbar?.top??999),
        ok:Math.round(sidebar?.top??999)===0&&Math.round(topbar?.top??999)===0,
      };
    });

    // B1: scroll inside .table-scroll; thead sticks at top of scroller
    const tableSticky=await page.evaluate(()=>{
      const scroll=document.querySelector('.desktop-only-table.table-scroll, .table-scroll');
      const th=document.querySelector('.desktop-only-table thead th, thead th');
      if(scroll){
        scroll.scrollTop=Math.min(900,scroll.scrollHeight);
        scroll.scrollLeft=scroll.scrollWidth;
      }
      const thr=th?.getBoundingClientRect();
      const sr=scroll?.getBoundingClientRect();
      const thPos=th?getComputedStyle(th).position:'missing';
      const scrollTop=Math.round(sr?.top??999);
      const thTop=Math.round(thr?.top??999);
      const ox=scroll?getComputedStyle(scroll).overflowX:'missing';
      const oy=scroll?getComputedStyle(scroll).overflowY:'missing';
      const canH=!!scroll&&scroll.scrollWidth>scroll.clientWidth+4;
      const headerVisible=!!th&&thPos==='sticky'&&Math.abs(thTop-scrollTop)<=4&&(thr?.width??0)>0;
      return {
        thPos,thTop,scrollTop,ox,oy,canH,
        scrollLeft:Math.round(scroll?.scrollLeft??0),
        headerVisible,
        ok:headerVisible&&(ox==='auto'||ox==='scroll')&&(oy==='auto'||oy==='scroll'),
      };
    });
    await page.screenshot({path:join(outDir,`timesheets-scrolled-${vp.name}.png`)});

    await page.evaluate(()=>{
      window.scrollTo(0,0);
      const scroll=document.querySelector('.table-scroll');
      if(scroll){scroll.scrollTop=0;scroll.scrollLeft=0;}
    });
    await page.waitForTimeout(200);
    const tableFeatures=await page.evaluate(()=>{
      const sortable=[...document.querySelectorAll('.th-sort')].length;
      const checks=[...document.querySelectorAll('.data-table input[type=checkbox], .desktop-only-table input[type=checkbox]')].length;
      const density=document.documentElement.dataset.tableDensity||'default';
      const openCols=[...document.querySelectorAll('.row-open')].length;
      const skip=!!document.querySelector('a.skip-link');
      const crumb=!!document.querySelector('nav.breadcrumb, nav[aria-label="Breadcrumb"], nav[aria-label="Fil d’Ariane"], nav[aria-label="Fil d\'Ariane"]');
      const approveBtns=[...document.querySelectorAll('button')].some(b=>/approve|approuver/i.test(b.textContent||''));
      return {sortable,checks,density,openCols,skip,crumb,approveBtns};
    });
    const contrast=await contrastSample(page);
    await page.screenshot({path:join(outDir,`timesheets-${vp.name}.png`)});

    // Command palette
    await page.keyboard.press('Control+K');
    await page.waitForTimeout(300);
    const palette=await page.evaluate(()=>({open:!!document.querySelector('.cmdk[role=dialog]')}));
    await page.screenshot({path:join(outDir,`palette-${vp.name}.png`)});
    await page.keyboard.press('Escape');

    // Approvals unified queue
    await page.goto(base+'/approvals',{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(700);
    const approvals=await page.evaluate(()=>{
      const tabs=[...document.querySelectorAll('.subnav button')].map(b=>b.textContent||'');
      const hasApprove=tabs.some(t=>/timesheet|feuille|apontamento|hojas?\s+de\s+horas/i.test(t));
      const hasPo=tabs.some(t=>/purchase|bon|commande|order|ordens?\s+de\s+compra|órdenes?\s+de\s+compra/i.test(t));
      const hasJha=tabs.some(t=>/jha|ast|apr|ats/i.test(t));
      const hasDaily=tabs.some(t=>/daily|journal|diário|bitácora/i.test(t));
      return {tabs,ok:hasApprove&&hasPo&&hasJha&&hasDaily};
    });
    await page.screenshot({path:join(outDir,`approvals-${vp.name}.png`)});

    // Skip link first focus
    await page.goto(base+'/timesheets',{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(400);
    await page.keyboard.press('Tab');
    const skipFocus=await page.evaluate(()=>{
      const el=document.activeElement;
      return {isSkip:el?.classList?.contains('skip-link')||(el?.getAttribute?.('href')==='#main-content'),tag:el?.tagName,text:(el?.textContent||'').slice(0,40)};
    });

    // axe on key pages
    const axeRoutes=['/','/timesheets','/approvals','/purchase-orders','/safety','/daily-logs','/change-orders','/job-costing','/cost-codes'];
    const axeSerious=[];
    for(const route of axeRoutes){
      await page.goto(base+route,{waitUntil:'domcontentloaded'});
      await page.waitForTimeout(500);
      const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze();
      const bad=results.violations.filter(v=>v.impact==='serious'||v.impact==='critical');
      if(bad.length)axeSerious.push({route,ids:bad.map(v=>v.id),nodes:bad.reduce((n,v)=>n+v.nodes.length,0)});
    }

    const sticky={...pageSticky,table:tableSticky,ok:pageSticky.ok&&tableSticky.ok};
    const vpOk=board.ok&&sticky.ok&&approvals.ok&&palette.open&&tableFeatures.sortable>0&&tableFeatures.checks>0&&tableFeatures.openCols===0&&tableFeatures.skip&&tableFeatures.crumb&&(contrast.thRatio??0)>=4.5&&(contrast.linkRatio??0)>=4.5&&axeSerious.length===0&&skipFocus.isSkip;
    report.viewports[vp.name]={board,sticky,tableFeatures,contrast,palette,approvals,skipFocus,axeSerious,ok:vpOk};
    if(!vpOk)report.ok=false;
    await context.close();
  }

  const context=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block'});
  const page=await context.newPage();
  await login(page);
  for(const [route,name] of [['/','overview'],['/purchase-orders','po'],['/safety','jha'],['/daily-logs','daily-logs'],['/change-orders','change-orders'],['/job-costing','job-costing'],['/cost-codes','cost-codes'],['/does-not-exist','not-found'],['/approvals','approvals-detail']]){
    await page.goto(base+route,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(600);
    await page.screenshot({path:join(outDir,`${name}-1366.png`)});
  }
  // return modal + density/columns UI
  await page.goto(base+'/timesheets',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(700);
  const returnBtn=page.locator('button',{hasText:/Return|Retourner/i}).first();
  if(await returnBtn.count()){
    await returnBtn.click();
    await page.waitForTimeout(300);
    await page.screenshot({path:join(outDir,'return-modal-1366.png')});
    await page.keyboard.press('Escape');
  }
  await page.screenshot({path:join(outDir,'timesheets-controls-1366.png')});
  await context.close();
}finally{
  await browser.close();
}

const out=join('/opt/cursor/artifacts','desktop-redesign-audit.json');
writeFileSync(out,JSON.stringify(report,null,2));
console.log(JSON.stringify({ok:report.ok,out,shots:outDir,summary:report.viewports},null,2));
if(!report.ok)process.exitCode=1;
