/**
 * FSD-01 / FSD-02 desktop regression probes (1366 and 1920).
 * Usage: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... node scripts/desktop-sticky-board-audit.mjs [before|after]
 */
import {chromium} from 'playwright';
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
}

async function measureBoard(page){
  await page.goto(base+'/board',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.app-shell',{timeout:20000});
  await page.waitForSelector('.board-column',{state:'attached',timeout:20000});
  await page.waitForTimeout(700);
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

async function measureSticky(page){
  await page.goto(base+'/timesheets',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.app-shell',{timeout:20000});
  await page.waitForSelector('.desktop-only-table table, table',{state:'attached',timeout:20000});
  await page.waitForTimeout(700);
  // Sticky thead is constrained to the table box; grow tbody so scrollY=1500 stays inside it.
  await page.evaluate(()=>{
    const tbody=document.querySelector('.desktop-only-table tbody, tbody');
    if(!tbody)return;
    const cols=tbody.querySelector('tr')?.children.length||5;
    for(let i=0;i<80;i++){
      const tr=document.createElement('tr');
      for(let c=0;c<cols;c++){
        const td=document.createElement('td');
        td.textContent=c===0?`Audit row ${i+1}`:`cell ${c}`;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
  });
  await page.evaluate(()=>window.scrollTo(0,1500));
  await page.waitForTimeout(300);
  return page.evaluate(()=>{
    const sidebar=document.querySelector('.sidebar');
    const topbar=document.querySelector('.topbar');
    const th=document.querySelector('.desktop-only-table thead th, thead th');
    const sb=sidebar?.getBoundingClientRect();
    const tb=topbar?.getBoundingClientRect();
    const thr=th?.getBoundingClientRect();
    const thStyle=th?getComputedStyle(th):null;
    const htmlOx=getComputedStyle(document.documentElement).overflowX;
    const bodyOx=getComputedStyle(document.body).overflowX;
    const sidebarTop=Math.round(sb?.top??9999);
    const topbarTop=Math.round(tb?.top??9999);
    const thTop=Math.round(thr?.top??9999);
    const thPos=thStyle?.position||'missing';
    const topbarH=Math.round(tb?.height??65);
    const headerVisible=!!th&&thPos==='sticky'&&thTop>=topbarH-2&&thTop<=topbarH+6&&thr.width>0&&thr.height>0;
    return {
      scrollY:Math.round(window.scrollY),
      sidebarTop,
      topbarTop,
      thTop,
      thPos,
      topbarH,
      htmlOverflowX:htmlOx,
      bodyOverflowX:bodyOx,
      headerVisible,
      ok:sidebarTop===0&&topbarTop===0&&headerVisible,
    };
  });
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

const browser=await chromium.launch();
const report={phase,ok:true,viewports:{},mobileNoHScroll:null};
try{
  for(const vp of viewports){
    const context=await browser.newContext({viewport:{width:vp.width,height:vp.height},serviceWorkers:'block'});
    const page=await context.newPage();
    page.setDefaultTimeout(20000);
    await login(page);

    const board=await measureBoard(page);
    await page.screenshot({path:join(outDir,`board-${vp.name}.png`),fullPage:false});

    const sticky=await measureSticky(page);
    await page.screenshot({path:join(outDir,`timesheets-scrolled1500-${vp.name}.png`),fullPage:false});

    report.viewports[vp.name]={board,sticky,ok:board.ok&&sticky.ok};
    if(!board.ok||!sticky.ok)report.ok=false;
    await context.close();
  }

  const mctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const mpage=await mctx.newPage();
  mpage.setDefaultTimeout(20000);
  await login(mpage);
  report.mobileNoHScroll=await measureMobileNoHScroll(mpage);
  if(!report.mobileNoHScroll.ok)report.ok=false;
  await mctx.close();
}finally{
  await browser.close();
}

const out=join('/opt/cursor/artifacts',`desktop-sticky-board-audit-${phase}.json`);
writeFileSync(out,JSON.stringify(report,null,2));
console.log(JSON.stringify({
  phase,
  ok:report.ok,
  out,
  shots:outDir,
  summary:Object.fromEntries(Object.entries(report.viewports).map(([k,v])=>([k,{
    boardDisplay:v.board.display,
    tops:v.board.tops,
    widths:v.board.widths,
    boardOk:v.board.ok,
    sidebarTop:v.sticky.sidebarTop,
    topbarTop:v.sticky.topbarTop,
    thPos:v.sticky.thPos,
    thTop:v.sticky.thTop,
    stickyOk:v.sticky.ok,
    overflowX:{html:v.sticky.htmlOverflowX,body:v.sticky.bodyOverflowX},
  }]))),
  mobileNoHScroll:report.mobileNoHScroll,
},null,2));
if(!report.ok&&phase!=='before')process.exitCode=1;
