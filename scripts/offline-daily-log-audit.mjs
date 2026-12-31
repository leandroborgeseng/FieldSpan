/**
 * Playwright: create a daily log with photo offline, then sync exactly once.
 * Usage: APP_URL=... node scripts/offline-daily-log-audit.mjs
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
}

await page.goto(base+'/',{waitUntil:'domcontentloaded'});
if(await page.locator('input[type=email]').count()){
  await page.fill('input[type=email]',email);
  await page.fill('input[type=password]',password);
  await page.click('button[type=submit]');
  await page.waitForSelector('.app-shell',{timeout:20000});
}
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
for(const route of ['/daily-logs','/daily-logs/new','/projects','/job-costing','/more']){
  await page.goto(base+route,{waitUntil:'networkidle'}).catch(async()=>{await page.goto(base+route,{waitUntil:'domcontentloaded'});});
  await page.waitForTimeout(900);
}
await shot('dl-offline-prep-online.png');

await context.setOffline(true);
await page.goto(base+'/daily-logs/new',{waitUntil:'domcontentloaded'}).catch(()=>{});
await page.waitForSelector('#f-projectId',{timeout:20000});
await shot('dl-offline-new.png');

const projectSelect=page.locator('#f-projectId');
const firstProject=await projectSelect.locator('option').nth(1).getAttribute('value');
if(firstProject)await projectSelect.selectOption(firstProject);
const uniqueDay='2026-11-'+String(10+Math.floor(Math.random()*18)).padStart(2,'0');
await page.locator('#f-workDate').fill(uniqueDay);
log.push({uniqueDay});
await page.locator('#f-activities').fill('ZZTESTE offline framing '+uniqueDay);
// weatherSource is a 3-option segmented control, not a <select>
const manualBtn=page.locator('.segmented button',{hasText:/Manual|Manuel/i});
if(await manualBtn.count())await manualBtn.click();
const summary=page.locator('#f-weatherSummary');
if(await summary.count())await summary.fill('Clear cold');
await page.locator('#f-photoCaption').fill('ZZTESTE north elevation');

const jpegB64='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z';
await page.evaluate(async(b64)=>{
  const bin=atob(b64);
  const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  const file=new File([bytes],'zzteste-offline.jpg',{type:'image/jpeg'});
  const input=document.querySelector('input[type=file][accept*="image"]');
  if(!input)return false;
  const dt=new DataTransfer();
  dt.items.add(file);
  input.files=dt.files;
  input.dispatchEvent(new Event('change',{bubbles:true}));
  return true;
},jpegB64);
await page.waitForTimeout(500);
await shot('dl-offline-filled.png');

await page.locator('.sticky-form-actions button',{hasText:/^Create$|^Créer$|^Criar$|^Crear$|Create daily|Nouveau|Criar |Crear /i}).first().click({timeout:10000});
await page.waitForTimeout(2000);
await shot('dl-offline-queued.png');

const queueBefore=await page.evaluate(async()=>{
  const dbp=indexedDB.open('fieldspan-offline');
  const db=await new Promise((res,rej)=>{dbp.onsuccess=()=>res(dbp.result);dbp.onerror=()=>rej(dbp.error);});
  if(!db.objectStoreNames.contains('outbox'))return [];
  const tx=db.transaction('outbox','readonly');
  const req=tx.objectStore('outbox').getAll();
  return await new Promise(r=>{req.onsuccess=()=>r(req.result||[]);});
});
log.push({queueBefore:queueBefore.map(i=>({id:i.id,resource:i.resource,status:i.status,hasPhoto:!!i.attachment,mime:i.attachment?.mimeType,blobType:i.attachment?.blob?.type,blobSize:i.attachment?.blob?.size}))});
const pendingIds=queueBefore.filter(i=>i.resource==='daily-logs').map(i=>i.id);
if(!pendingIds.length){
  const report={ok:false,error:'no daily-logs outbox item after offline create',log,body:await page.locator('body').innerText().catch(()=> '')};
  writeFileSync(join(outDir,'offline-daily-log-audit.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  await browser.close();
  process.exit(1);
}

let createPosts=0;
let photoPosts=0;
page.on('request',(req)=>{
  if(req.method()!=='POST')return;
  const u=req.url();
  if(!u.includes('/api/records/daily-logs'))return;
  if(u.includes('/photo'))photoPosts+=1;
  else if(!u.includes('/transition')&&!u.includes('/refresh'))createPosts+=1;
});

await context.setOffline(false);
await page.waitForTimeout(800);
await page.goto(base+'/more',{waitUntil:'domcontentloaded'});
await page.waitForTimeout(800);
const syncBtn=page.locator('button',{hasText:/Sync now/i}).first();
if(await syncBtn.count())await syncBtn.click();
await page.waitForTimeout(8000);
// Wait until outbox daily-log item clears or fails
for(let i=0;i<20;i++){
  const left=await page.evaluate(async(ids)=>{
    const dbp=indexedDB.open('fieldspan-offline');
    const db=await new Promise((res,rej)=>{dbp.onsuccess=()=>res(dbp.result);dbp.onerror=()=>rej(dbp.error);});
    if(!db.objectStoreNames.contains('outbox'))return 0;
    const tx=db.transaction('outbox','readonly');
    const req=tx.objectStore('outbox').getAll();
    const all=await new Promise(r=>{req.onsuccess=()=>r(req.result||[]);});
    return all.filter(x=>ids.includes(x.id)&&(x.status==='pending'||x.status==='syncing')).length;
  },pendingIds);
  if(left===0)break;
  await page.waitForTimeout(1000);
}
await shot('dl-offline-synced.png');

const queueAfter=await page.evaluate(async()=>{
  const dbp=indexedDB.open('fieldspan-offline');
  const db=await new Promise((res,rej)=>{dbp.onsuccess=()=>res(dbp.result);dbp.onerror=()=>rej(dbp.error);});
  if(!db.objectStoreNames.contains('outbox'))return [];
  const tx=db.transaction('outbox','readonly');
  const req=tx.objectStore('outbox').getAll();
  return await new Promise(r=>{req.onsuccess=()=>r(req.result||[]);});
});
const stillPending=queueAfter.filter(i=>pendingIds.includes(i.id));
log.push({createPosts,photoPosts,stillPending:stillPending.length,queueAfter:queueAfter.map(i=>({id:i.id,status:i.status,lastError:i.lastError}))});

await page.goto(base+'/daily-logs',{waitUntil:'domcontentloaded'});
await page.waitForTimeout(1000);
await shot('dl-offline-list-synced.png');

await browser.close();
// One create POST (idempotent). Photo is a second POST with -photo key.
const ok=createPosts===1&&stillPending.length===0;
const report={ok,createPosts,photoPosts,stillPending:stillPending.length,log};
writeFileSync(join(outDir,'offline-daily-log-audit.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(!ok)process.exitCode=1;
