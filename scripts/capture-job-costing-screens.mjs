/**
 * Screenshots for N3 job costing PR evidence.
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

const projects=await dpage.evaluate(async()=>(await fetch('/api/records/projects?limit=20')).json());
const codes=await dpage.evaluate(async()=>(await fetch('/api/records/cost-codes?limit=20')).json());
const pid=codes.items?.[0]?.projectId||projects.items?.[0]?.id;

await dpage.goto(base+'/job-costing'+(pid?'/'+pid:''),{waitUntil:'domcontentloaded'});
await dpage.waitForTimeout(1200);
await dpage.screenshot({path:join(outDir,'desktop-1366-job-costing-panel.png'),fullPage:false});

await dpage.goto(base+'/cost-codes',{waitUntil:'domcontentloaded'});
await dpage.waitForTimeout(900);
await dpage.screenshot({path:join(outDir,'desktop-1366-cost-codes.png'),fullPage:false});

if(pid){
  await dpage.goto(base+'/job-costing/'+pid,{waitUntil:'domcontentloaded'});
  await dpage.waitForTimeout(1000);
  // Highlight overrun row if present
  await dpage.evaluate(()=>{
    const rows=[...document.querySelectorAll('tr, .mobile-card')];
    const over=rows.find(r=>/Over budget|Dépassement|OVER/i.test(r.innerText||''));
    if(over)over.scrollIntoView({block:'center'});
  });
  await dpage.screenshot({path:join(outDir,'desktop-1366-overrun-alert.png'),fullPage:false});

  await dpage.goto(base+'/projects/'+pid,{waitUntil:'domcontentloaded'});
  await dpage.waitForTimeout(1200);
  await dpage.screenshot({path:join(outDir,'desktop-1366-project-job-cost-section.png'),fullPage:true});

  const csv=await dpage.request.get(base+'/api/records/projects/'+pid+'/job-costing.csv');
  const text=await csv.text();
  writeFileSync(join(outDir,'job-costing-sample.csv'),text);
  await dpage.setContent('<pre style="font:14px/1.4 ui-monospace,monospace;padding:24px;white-space:pre-wrap">'+text.replaceAll('<','&lt;').slice(0,2500)+'</pre>');
  await dpage.screenshot({path:join(outDir,'desktop-1366-csv-sample.png'),fullPage:false});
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

await mpage.goto(base+'/approvals',{waitUntil:'domcontentloaded'});
await mpage.waitForTimeout(800);
const coTab=mpage.locator('.subnav button',{hasText:/Change orders|Ordres/i}).first();
if(await coTab.count())await coTab.click();
await mpage.waitForTimeout(700);
await mpage.screenshot({path:join(outDir,'mobile-390-approvals-cards.png'),fullPage:true});
await mobile.close();
await browser.close();
console.log('Wrote screenshots to',outDir);
