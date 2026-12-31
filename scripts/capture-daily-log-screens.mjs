/**
 * Capture N1 Daily log PR screenshots (mobile 390 + desktop 1366).
 */
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs';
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
const outDir='/opt/cursor/artifacts/daily-log-pr';
mkdirSync(outDir,{recursive:true});

async function login(page){
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  if(await page.locator('input[type=email]').count()){
    await page.fill('input[type=email]',email);
    await page.fill('input[type=password]',password);
    await page.click('button[type=submit]');
    await page.waitForSelector('.app-shell',{timeout:20000});
  }
}

const browser=await chromium.launch();

// Mobile 390
{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  await login(page);
  await page.goto(base+'/daily-logs',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(900);
  await page.screenshot({path:join(outDir,'mobile-390-list.png'),fullPage:true});

  await page.goto(base+'/daily-logs/new',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(900);
  await page.screenshot({path:join(outDir,'mobile-390-new.png'),fullPage:true});

  // open first existing log for sections / signature UI
  await page.goto(base+'/daily-logs',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(700);
  const link=page.locator('a.mobile-card, table a.record-link, .table-scroll a').first();
  if(await link.count()){
    await link.click();
    await page.waitForTimeout(1000);
    await page.screenshot({path:join(outDir,'mobile-390-detail-sections.png'),fullPage:true});
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    await page.waitForTimeout(400);
    await page.screenshot({path:join(outDir,'mobile-390-workflow-signature.png'),fullPage:true});
  }
  await context.close();
}

// Desktop 1366
{
  const context=await browser.newContext({viewport:{width:1366,height:768}});
  const page=await context.newPage();
  await login(page);
  await page.goto(base+'/daily-logs',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(900);
  await page.screenshot({path:join(outDir,'desktop-1366-list.png')});

  const row=page.locator('.table-scroll tbody tr a, a.record-link').first();
  if(await row.count()){
    await row.click();
    await page.waitForTimeout(1000);
    await page.screenshot({path:join(outDir,'desktop-1366-detail.png')});
    const url=page.url();
    const id=url.split('/').pop();
    // PDF via API rewrite
    const pdfPath=join(outDir,'desktop-1366-daily-log.pdf');
    const res=await page.request.get(base+'/api/records/daily-logs/'+id+'/pdf');
    writeFileSync(pdfPath,await res.body());
    // open pdf bytes as data page isn't useful; screenshot detail with export button instead
  }

  await page.goto(base+'/approvals',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(800);
  const dailyTab=page.locator('.subnav button',{hasText:/Daily|Journal/i});
  if(await dailyTab.count())await dailyTab.click();
  await page.waitForTimeout(500);
  await page.screenshot({path:join(outDir,'desktop-1366-approvals.png')});
  await context.close();
}

await browser.close();

// Copy offline audit shots into PR folder
for(const name of ['dl-offline-queued.png','dl-offline-synced.png','dl-offline-filled.png','dl-offline-list-synced.png']){
  try{copyFileSync(join('/opt/cursor/artifacts',name),join(outDir,name));}catch{/* ignore */}
}
console.log(JSON.stringify({ok:true,outDir},null,2));
