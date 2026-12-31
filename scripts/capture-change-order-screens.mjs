/**
 * Screenshots for N2 change orders PR evidence.
 */
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const base=process.env.APP_URL||'http://127.0.0.1:3000';
const email=process.env.SEED_ADMIN_EMAIL;
const password=process.env.SEED_ADMIN_PASSWORD;
if(!email||!password)throw new Error('SEED_ADMIN_EMAIL/PASSWORD required');
const outDir='/opt/cursor/artifacts/change-orders-pr';
mkdirSync(outDir,{recursive:true});

const browser=await chromium.launch();
async function login(page){
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(500);
  const emailInput=page.locator('input[type=email]');
  if(await emailInput.count()){
    await emailInput.fill(email);
    await page.fill('input[type=password]',password);
    await page.click('button[type=submit]');
  }
  await page.waitForSelector('.app-shell',{timeout:30000});
  // Confirm authenticated API
  const me=await page.evaluate(async()=>{
    const r=await fetch('/api/auth/me');
    return {status:r.status,body:await r.json().catch(()=>null)};
  });
  if(me.status!==200)throw new Error('auth/me failed: '+JSON.stringify(me));
  return me;
}

const desk=await browser.newContext({viewport:{width:1366,height:900}});
const dpage=await desk.newPage();
console.log('login',await login(dpage));

await dpage.goto(base+'/change-orders',{waitUntil:'domcontentloaded'});
await dpage.waitForFunction(()=>document.body.innerText.includes('CO-001')||document.body.innerText.includes('Change orders'),null,{timeout:20000});
await dpage.waitForTimeout(800);
const listText=await dpage.locator('body').innerText();
console.log('list snippet',listText.slice(0,300));
await dpage.screenshot({path:join(outDir,'desktop-1366-list.png'),fullPage:false});

await dpage.goto(base+'/change-orders/cmybaj6kz0007jsz2d3h3o307',{waitUntil:'domcontentloaded'});
await dpage.waitForTimeout(1200);
await dpage.screenshot({path:join(outDir,'desktop-1366-detail.png'),fullPage:true});

await dpage.goto(base+'/approvals',{waitUntil:'domcontentloaded'});
await dpage.waitForTimeout(800);
const coTab=dpage.locator('.subnav button',{hasText:/Change orders|Ordres/i}).first();
if(await coTab.count())await coTab.click();
await dpage.waitForTimeout(700);
await dpage.screenshot({path:join(outDir,'desktop-1366-approvals.png'),fullPage:false});

const projects=await dpage.evaluate(async()=>(await fetch('/api/records/projects?limit=1')).json());
const pid=projects.items?.[0]?.id;
if(pid){
  await dpage.goto(base+'/projects/'+pid,{waitUntil:'domcontentloaded'});
  await dpage.waitForTimeout(1200);
  await dpage.screenshot({path:join(outDir,'desktop-1366-project-contract.png'),fullPage:true});
}

await dpage.goto(base+'/',{waitUntil:'domcontentloaded'});
await dpage.waitForTimeout(1000);
await dpage.screenshot({path:join(outDir,'desktop-1366-overview-kpi.png'),fullPage:false});

const cos=await dpage.evaluate(async()=>(await fetch('/api/records/change-orders?limit=5')).json());
const approved=cos.items?.find(x=>x.status==='APPROVED')||cos.items?.[0];
if(approved){
  const res=await dpage.request.get(base+'/api/records/change-orders/'+approved.id+'/pdf');
  const buf=Buffer.from(await res.body());
  writeFileSync(join(outDir,'change-order.pdf'),buf);
  await dpage.goto(base+'/change-orders/'+approved.id,{waitUntil:'domcontentloaded'});
  await dpage.waitForTimeout(800);
  await dpage.screenshot({path:join(outDir,'desktop-1366-pdf-ready.png'),fullPage:false});
}
await desk.close();

const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const mpage=await mobile.newPage();
await login(mpage);
await mpage.goto(base+'/change-orders',{waitUntil:'domcontentloaded'});
await mpage.waitForFunction(()=>document.body.innerText.includes('CO-001'),null,{timeout:20000});
await mpage.waitForTimeout(600);
await mpage.screenshot({path:join(outDir,'mobile-390-list.png'),fullPage:false});
await mpage.goto(base+'/change-orders/cmybaj6kz0007jsz2d3h3o307',{waitUntil:'domcontentloaded'});
await mpage.waitForTimeout(1000);
await mpage.screenshot({path:join(outDir,'mobile-390-detail.png'),fullPage:true});
await mpage.goto(base+'/change-orders/new',{waitUntil:'domcontentloaded'});
await mpage.waitForTimeout(1000);
await mpage.screenshot({path:join(outDir,'mobile-390-form.png'),fullPage:true});
await mobile.close();
await browser.close();
console.log(JSON.stringify({ok:true,outDir,approvedId:approved?.id||null},null,2));
