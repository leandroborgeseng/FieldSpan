/**
 * FSD-01 / FSD-02 / B1 desktop probes (1024, 1280, 1366, 1920) on Chromium + WebKit.
 * Usage: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... node scripts/desktop-sticky-board-audit.mjs [before|after|check]
 *
 * B1 strategy (documented): option (a) — `.table-scroll{overflow:auto;max-height:…}` with
 * `thead th{position:sticky;top:0}` inside that scroller, so wide tables scroll horizontally
 * without clipping under html/body overflow-x:clip, while thead stays pinned in the scroller
 * and page-level sticky sidebar/topbar keep working.
 */
import {chromium,webkit} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const phase=process.argv[2]==='before'?'before':process.argv[2]==='after'?'after':'check';
const base=process.env.APP_URL||'http://127.0.0.1:3000';
const env=Object.fromEntries(
  readFileSync(new URL('../apps/api/.env',import.meta.url),'utf8')
    .split('\n')
    .filter(l=>l.includes('=')&&!l.startsWith('#'))
    .map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,'')];}),
);
const email=process.env.SEED_ADMIN_EMAIL||env.SEED_ADMIN_EMAIL;
const password=process.env.SEED_ADMIN_PASSWORD||env.SEED_ADMIN_PASSWORD;
const outDir=join('/opt/cursor/artifacts',`desktop-${phase}`);
mkdirSync(outDir,{recursive:true});

const viewports=[
  {name:'1024',width:1024,height:768},
  {name:'1280',width:1280,height:800},
  {name:'1366',width:1366,height:768},
  {name:'1920',width:1920,height:1080},
];
const engines=[
  {name:'chromium',launcher:chromium},
  {name:'webkit',launcher:webkit},
];
const tableRoutes=['/timesheets','/purchase-orders','/approvals','/progress','/audit','/daily-logs','/change-orders','/cost-codes','/job-costing'];

async function login(page){
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('input[type=email], .app-shell',{timeout:20000});
  if(await page.locator('input[type=email]').count()){
    await page.fill('input[type=email]',email);
    await page.fill('input[type=password]',password);
    await page.click('button[type=submit]');
  }
  await page.waitForSelector('.app-shell',{timeout:20000});
}

async function measureBoard(page){
  await page.goto(base+'/board',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.app-shell',{timeout:20000});
  await page.waitForSelector('.board-column',{state:'attached',timeout:20000});
  await page.waitForTimeout(500);
  return page.evaluate(()=>{
    const board=document.querySelector('.desktop-board.board, .board.desktop-board, .desktop-board');
    const cols=[...document.querySelectorAll('.board-column')].map(el=>{
      const r=el.getBoundingClientRect();
      return {top:Math.round(r.top),left:Math.round(r.left),width:Math.round(r.width),height:Math.round(r.height)};
    });
    const tops=cols.map(c=>c.top);
    const widths=cols.map(c=>c.width);
    const sameTop=tops.length===4&&tops.every(t=>Math.abs(t-tops[0])<=2);
    const similarWidth=widths.length===4&&widths.every(w=>Math.abs(w-widths[0])<=24);
    const display=board?getComputedStyle(board).display:'missing';
    return {display,cols,tops,widths,sameTop,similarWidth,ok:sameTop&&similarWidth&&display==='grid'};
  });
}

async function growTableRows(page){
  await page.evaluate(()=>{
    const tbody=document.querySelector('.desktop-only-table tbody, .table-scroll tbody, tbody');
    if(!tbody)return;
    const cols=tbody.querySelector('tr')?.children.length||5;
    const need=Math.max(60,tbody.querySelectorAll('tr').length+8);
    const have=tbody.querySelectorAll('tr').length;
    for(let i=have;i<need;i++){
      const tr=document.createElement('tr');
      for(let c=0;c<cols;c++){
        const td=document.createElement('td');
        td.textContent=c===0?`Audit row ${i+1}`:`cell ${c}`;
        if(c===cols-1){
          const a=document.createElement('a');
          a.className='row-open';
          a.textContent='Open';
          a.href='#';
          a.setAttribute('aria-label','Open record');
          td.textContent='';
          td.appendChild(a);
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
  });
}

async function measureStickyAndHScroll(page,route){
  await page.goto(base+route,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.app-shell',{timeout:20000});
  // Record pages fetch async — wait for the desktop table, do not skip on first paint.
  try{
    await page.waitForSelector('.desktop-only-table table, .table-scroll table',{state:'attached',timeout:25000});
  }catch{
    const diag=await page.evaluate(()=>({
      url:location.pathname,
      title:document.title,
      loading:!!document.querySelector('.spinner, [aria-busy="true"]'),
      tables:document.querySelectorAll('table').length,
      hasTableScroll:!!document.querySelector('.table-scroll'),
      body:document.querySelector('.page-content')?.innerText?.slice(0,160)||'',
    }));
    return {route,skipped:false,ok:false,reason:'desktop table not rendered',diag};
  }
  await page.waitForTimeout(300);
  await growTableRows(page);

  const before=await page.evaluate(()=>{
    const scroll=document.querySelector('.desktop-only-table.table-scroll, .table-scroll.desktop-only-table, .table-scroll');
    const table=scroll?.querySelector('table')||document.querySelector('table');
    const open=document.querySelector('a.row-open, .row-open, td a[aria-label="Open record"]');
    return {
      containerW:Math.round(scroll?.clientWidth??0),
      tableW:Math.round(table?.scrollWidth??table?.getBoundingClientRect().width??0),
      scrollW:Math.round(scroll?.scrollWidth??0),
      maxScrollLeft:Math.max(0,(scroll?.scrollWidth??0)-(scroll?.clientWidth??0)),
      maxScrollTop:Math.max(0,(scroll?.scrollHeight??0)-(scroll?.clientHeight??0)),
      overflowX:scroll?getComputedStyle(scroll).overflowX:'missing',
      overflowY:scroll?getComputedStyle(scroll).overflowY:'missing',
      maxHeight:scroll?getComputedStyle(scroll).maxHeight:'missing',
      hasOpen:!!open,
    };
  });

  // Horizontal: scroll to end so last column / Open is reachable
  await page.evaluate(()=>{
    const scroll=document.querySelector('.desktop-only-table.table-scroll, .table-scroll.desktop-only-table, .table-scroll');
    if(scroll)scroll.scrollLeft=scroll.scrollWidth;
  });
  await page.waitForTimeout(200);
  const hScroll=await page.evaluate(()=>{
    const scroll=document.querySelector('.desktop-only-table.table-scroll, .table-scroll.desktop-only-table, .table-scroll');
    const open=document.querySelector('a.row-open, .row-open, td a[aria-label="Open record"]')
      ||[...document.querySelectorAll('td a')].find(a=>/open/i.test(a.textContent||a.getAttribute('aria-label')||''));
    const lastCell=open
      ||document.querySelector('.desktop-only-table thead th:last-child, .table-scroll thead th:last-child, thead th:last-child')
      ||document.querySelector('.desktop-only-table tbody tr td:last-child, .table-scroll tbody tr td:last-child');
    const thr=lastCell?.getBoundingClientRect();
    const sr=scroll?.getBoundingClientRect();
    const fits=(scroll?.scrollWidth??0)<=(scroll?.clientWidth??0)+1;
    const lastColVisible=!!lastCell&&!!sr&&thr.right<=sr.right+2&&thr.left>=sr.left-2&&thr.width>0&&thr.height>0;
    const openVisible=!!open&&lastColVisible;
    return {
      scrollLeft:Math.round(scroll?.scrollLeft??0),
      fits,
      openVisible,
      lastColVisible,
      openRight:Math.round(thr?.right??-1),
      containerRight:Math.round(sr?.right??-1),
      ok:fits||openVisible||lastColVisible,
    };
  });

  // Vertical inside scroller: thead sticky at top:0 of .table-scroll
  await page.evaluate(()=>{
    const scroll=document.querySelector('.desktop-only-table.table-scroll, .table-scroll.desktop-only-table, .table-scroll');
    if(scroll){scroll.scrollLeft=0;scroll.scrollTop=Math.min(900,scroll.scrollHeight);}
  });
  await page.waitForTimeout(200);
  const vSticky=await page.evaluate(()=>{
    const scroll=document.querySelector('.desktop-only-table.table-scroll, .table-scroll.desktop-only-table, .table-scroll');
    const th=document.querySelector('.desktop-only-table thead th, .table-scroll thead th, thead th');
    const sidebar=document.querySelector('.sidebar');
    const topbar=document.querySelector('.topbar');
    const sr=scroll?.getBoundingClientRect();
    const thr=th?.getBoundingClientRect();
    const thStyle=th?getComputedStyle(th):null;
    const sidebarTop=Math.round(sidebar?.getBoundingClientRect().top??9999);
    const topbarTop=Math.round(topbar?.getBoundingClientRect().top??9999);
    const thTop=Math.round(thr?.top??9999);
    const scrollTop=Math.round(sr?.top??0);
    const thPos=thStyle?.position||'missing';
    const thStickyTop=thStyle?.top||'';
    // thead should stick near the top edge of the scrollport
    const headerVisible=!!th&&thPos==='sticky'&&Math.abs(thTop-scrollTop)<=4&&thr.width>0&&thr.height>0;
    return {
      scrollTopInner:Math.round(scroll?.scrollTop??0),
      sidebarTop,
      topbarTop,
      thTop,
      scrollportTop:scrollTop,
      thPos,
      thStickyTop,
      headerVisible,
      ok:sidebarTop===0&&topbarTop===0&&headerVisible,
    };
  });

  // Page-level sticky still holds with overflow-x:clip (scroll window if possible)
  await page.evaluate(()=>{
    const pad=document.getElementById('fsd-page-pad')||document.createElement('div');
    pad.id='fsd-page-pad';
    pad.style.height='1800px';
    document.querySelector('.page-content')?.appendChild(pad);
    window.scrollTo(0,1200);
  });
  await page.waitForTimeout(200);
  const pageSticky=await page.evaluate(()=>{
    const sidebarTop=Math.round(document.querySelector('.sidebar')?.getBoundingClientRect().top??9999);
    const topbarTop=Math.round(document.querySelector('.topbar')?.getBoundingClientRect().top??9999);
    return {
      scrollY:Math.round(window.scrollY),
      sidebarTop,
      topbarTop,
      htmlOverflowX:getComputedStyle(document.documentElement).overflowX,
      bodyOverflowX:getComputedStyle(document.body).overflowX,
      ok:sidebarTop===0&&topbarTop===0,
    };
  });
  await page.evaluate(()=>{window.scrollTo(0,0);document.getElementById('fsd-page-pad')?.remove();});

  const ok=hScroll.ok&&vSticky.ok&&pageSticky.ok;
  return {route,before,hScroll,vSticky,pageSticky,ok};
}

async function measureMobileNoHScroll(page){
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'/board',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(400);
  return page.evaluate(()=>{
    const sw=document.documentElement.scrollWidth;
    const cw=document.documentElement.clientWidth;
    return {sw,cw,ok:sw<=cw};
  });
}

const report={phase,ok:true,strategy:'(a) table-scroll overflow:auto + max-height; thead sticky top:0',engines:{}};
for(const engine of engines){
  const browser=await engine.launcher.launch();
  report.engines[engine.name]={viewports:{},mobileNoHScroll:null,ok:true};
  try{
    for(const vp of viewports){
      const context=await browser.newContext({viewport:{width:vp.width,height:vp.height},serviceWorkers:'block'});
      const page=await context.newPage();
      page.setDefaultTimeout(20000);
      await login(page);

      const board=await measureBoard(page);
      if(engine.name==='chromium'&&(vp.name==='1024'||vp.name==='1280'||vp.name==='1366')){
        await page.screenshot({path:join(outDir,`board-${vp.name}-${engine.name}.png`),fullPage:false});
      }

      const tables={};
      for(const route of tableRoutes){
        tables[route]=await measureStickyAndHScroll(page,route);
        if(!tables[route].ok)report.engines[engine.name].ok=false;
      }

      // Evidence shots: timesheets scrolled to end H+V at 1024 and 1280
      if(engine.name==='chromium'&&(vp.name==='1024'||vp.name==='1280')){
        await page.goto(base+'/timesheets',{waitUntil:'domcontentloaded'});
        await page.waitForSelector('.table-scroll table',{timeout:20000});
        await growTableRows(page);
        await page.evaluate(()=>{
          const scroll=document.querySelector('.table-scroll');
          if(scroll){scroll.scrollLeft=scroll.scrollWidth;scroll.scrollTop=Math.min(600,scroll.scrollHeight);}
        });
        await page.waitForTimeout(300);
        await page.screenshot({path:join(outDir,`timesheets-hvend-${vp.name}-${engine.name}.png`),fullPage:false});
      }

      const sticky=tables['/timesheets'];
      report.engines[engine.name].viewports[vp.name]={board,tables,ok:board.ok&&Object.values(tables).every(t=>t.ok)};
      if(!board.ok||!Object.values(tables).every(t=>t.ok)){
        report.engines[engine.name].ok=false;
        report.ok=false;
      }
      await context.close();
    }

    const mctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const mpage=await mctx.newPage();
    mpage.setDefaultTimeout(20000);
    await login(mpage);
    report.engines[engine.name].mobileNoHScroll=await measureMobileNoHScroll(mpage);
    if(!report.engines[engine.name].mobileNoHScroll.ok){
      report.engines[engine.name].ok=false;
      report.ok=false;
    }
    await mctx.close();
  }finally{
    await browser.close();
  }
}

const out=join('/opt/cursor/artifacts',`desktop-sticky-board-audit-${phase}.json`);
writeFileSync(out,JSON.stringify(report,null,2));

function summarize(){
  const summary={};
  for(const [eng,data] of Object.entries(report.engines)){
    summary[eng]={ok:data.ok,mobileNoHScroll:data.mobileNoHScroll,viewports:{}};
    for(const [vp,v] of Object.entries(data.viewports)){
      summary[eng].viewports[vp]={
        boardDisplay:v.board.display,
        tops:v.board.tops,
        boardOk:v.board.ok,
        tables:Object.fromEntries(Object.entries(v.tables).map(([route,t])=>[route,{
          skipped:!!t.skipped,
          containerW:t.before?.containerW,
          tableW:t.before?.tableW,
          fits:t.hScroll?.fits,
          openVisible:t.hScroll?.openVisible,
          lastColVisible:t.hScroll?.lastColVisible,
          hOk:t.hScroll?.ok,
          thPos:t.vSticky?.thPos,
          thTop:t.vSticky?.thTop,
          sidebarTop:t.vSticky?.sidebarTop,
          topbarTop:t.vSticky?.topbarTop,
          headerVisible:t.vSticky?.headerVisible,
          pageSidebarTop:t.pageSticky?.sidebarTop,
          pageTopbarTop:t.pageSticky?.topbarTop,
          ok:t.ok,
        }])),
      };
    }
  }
  return summary;
}

console.log(JSON.stringify({phase,ok:report.ok,strategy:report.strategy,out,shots:outDir,summary:summarize()},null,2));
if(!report.ok&&phase!=='before')process.exitCode=1;
