/**
 * Playwright offline session/navigation probe (B3 / FS-M-12).
 * Usage: APP_URL=... node scripts/offline-session-audit.mjs
 * Reads SEED_* from apps/api/.env (does not print secrets).
 */
import {chromium} from 'playwright';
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
const outDir='/opt/cursor/artifacts';
mkdirSync(outDir,{recursive:true});

const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'allow'});
const page=await context.newPage();
const log=[];

async function shot(name){
  const path=join(outDir,name);
  await page.screenshot({path,fullPage:true});
  log.push({shot:path});
  return path;
}

await page.goto(base+'/',{waitUntil:'domcontentloaded'});
if(await page.locator('input[type=email]').count()){
  await page.fill('input[type=email]',email);
  await page.fill('input[type=password]',password);
  await page.click('button[type=submit]');
  await page.waitForSelector('.app-shell',{timeout:20000});
}
await page.waitForTimeout(1000);
// Activate the latest SW and reload so runtime caching rules apply.
await page.evaluate(async()=>{
  const reg=await navigator.serviceWorker.getRegistration();
  if(reg?.waiting)reg.waiting.postMessage({type:'SKIP_WAITING'});
});
await page.waitForTimeout(500);
await page.reload({waitUntil:'domcontentloaded'});
await page.waitForSelector('.app-shell, input[type=email]',{timeout:20000});
if(await page.locator('input[type=email]').count()){
  await page.fill('input[type=email]',email);
  await page.fill('input[type=password]',password);
  await page.click('button[type=submit]');
  await page.waitForSelector('.app-shell',{timeout:20000});
}
await page.waitForFunction(()=>navigator.serviceWorker.controller!=null,{timeout:30000}).catch(()=>{});
await page.waitForTimeout(800);
const afterLogin=await page.evaluate(()=>({actor:!!localStorage.getItem('fs-actor-cache'),sw:!!navigator.serviceWorker.controller,keys:Object.keys(localStorage)}));
log.push({afterLogin});

for(const route of ['/timesheets','/safety','/daily-logs','/change-orders','/job-costing','/cost-codes','/projects','/tasks','/timesheets/new','/safety/new','/daily-logs/new','/change-orders/new','/more']){
  await page.goto(base+route,{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(700);
}
const hasActor=await page.evaluate(()=>!!localStorage.getItem('fs-actor-cache'));
const sw=await page.evaluate(()=>!!navigator.serviceWorker.controller);
log.push({warmed:true,hasActor,sw,emailLen:email?.length||0});
if(!hasActor){
  const report={ok:false,error:'missing fs-actor-cache after warm',log};
  writeFileSync(join(outDir,'offline-session-audit.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  await browser.close();
  process.exit(1);
}

await context.setOffline(true);
log.push({offline:true});

const checks=[];
for(const route of ['/timesheets','/safety','/daily-logs','/change-orders','/job-costing','/cost-codes','/timesheets/new','/safety/new','/daily-logs/new','/change-orders/new','/offline']){
  await page.goto(base+route,{waitUntil:'domcontentloaded'}).catch(()=>{});
  await page.waitForTimeout(800);
  const body=await page.locator('body').innerText().catch(()=> '');
  const hasLogin=await page.locator('input[type=email]').count()>0;
  const failedFetch=/Failed to fetch/i.test(body);
  const hasShell=await page.locator('.app-shell, .offline-shell, .mobile-bottom').count()>0;
  const ok=!hasLogin&&!failedFetch&&hasShell;
  checks.push({route,hasLogin,failedFetch,hasShell,ok});
  await shot(`offline-after-${route.replace(/\//g,'-')||'home'}.png`);
}

await page.goto(base+'/timesheets',{waitUntil:'domcontentloaded'}).catch(()=>{});
await page.waitForTimeout(400);
if(await page.locator('.mobile-bottom a').count()){
  await page.locator('.mobile-bottom a').nth(3).click().catch(()=>{});
  await page.waitForTimeout(600);
  const body=await page.locator('body').innerText().catch(()=> '');
  const hasLogin=await page.locator('input[type=email]').count()>0;
  const failedFetch=/Failed to fetch/i.test(body);
  checks.push({route:'spa-bottom-nav',hasLogin,failedFetch,ok:!hasLogin&&!failedFetch});
  await shot('offline-spa-nav.png');
}

await context.setOffline(false);
await browser.close();

const ok=checks.every(c=>c.ok);
const report={ok,checks,log};
writeFileSync(join(outDir,'offline-session-audit.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(!ok)process.exitCode=1;
