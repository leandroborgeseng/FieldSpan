/**
 * Run an audit script after forcing fs-locale in the browser via env FS_LOCALE.
 * Usage: FS_LOCALE=pt-BR node scripts/set-locale-and-audit.mjs scripts/mobile-audit.mjs
 */
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const locale=process.env.FS_LOCALE||'en';
const script=process.argv[2];
if(!script){console.error('Usage: FS_LOCALE=xx node scripts/set-locale-and-audit.mjs <audit.mjs>');process.exit(2);}

const base=process.env.APP_URL||'http://127.0.0.1:3000';
const email=process.env.SEED_ADMIN_EMAIL||'admin@aion.local';
const password=process.env.SEED_ADMIN_PASSWORD||'ZZTESTE-Admin-12';

const browser=await chromium.launch();
const context=await browser.newContext();
await context.addInitScript(loc=>{localStorage.setItem('fs-locale',loc);},locale);
const page=await context.newPage();
await page.goto(base+'/',{waitUntil:'domcontentloaded'});
if(await page.locator('input[type=email]').count()){
  await page.fill('input[type=email]',email);
  await page.fill('input[type=password]',password);
  await page.click('button[type=submit]');
  await page.waitForSelector('.app-shell',{timeout:20000});
}
await page.evaluate(async loc=>{
  localStorage.setItem('fs-locale',loc);
  try{await fetch('/api/auth/locale',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({locale:loc})});}catch{}
},locale);
await page.reload({waitUntil:'domcontentloaded'});
await page.waitForTimeout(500);
const storage=await context.storageState();
await browser.close();

const statePath=`/tmp/fs-locale-${locale}.json`;
await import('node:fs').then(fs=>fs.writeFileSync(statePath,JSON.stringify(storage)));

const env={...process.env,SEED_ADMIN_EMAIL:email,SEED_ADMIN_PASSWORD:password,FS_STORAGE_STATE:statePath,FS_LOCALE:locale};
const child=spawn(process.execPath,[script],{stdio:'inherit',env});
child.on('exit',code=>process.exit(code??1));
