/**
 * Capture mobile viewport screenshots for FieldSpan before/after comparison.
 * Usage: node scripts/capture-mobile-screens.mjs before|after
 */
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';

const phase=process.argv[2]==='after'?'after':'before';
const out=join('/opt/cursor/artifacts',phase);
mkdirSync(out,{recursive:true});
const email=process.env.SEED_ADMIN_EMAIL||'admin@aion.local';
const password=process.env.SEED_ADMIN_PASSWORD||'';
const base=process.env.APP_URL||'http://127.0.0.1:3000';

const routes=[
  ['login','/'],
  ['overview','/'],
  ['site','/site'],
  ['projects','/projects'],
  ['workforce','/workers'],
  ['timesheets','/timesheets'],
  ['timesheets-new','/timesheets/new'],
  ['safety','/safety'],
  ['safety-new','/safety/new'],
  ['daily-logs','/daily-logs'],
  ['daily-logs-new','/daily-logs/new'],
  ['calendar','/calendar'],
  ['users','/users'],
  ['settings','/settings'],
  ['board','/board'],
  ['approvals','/approvals'],
  ['more','/more'],
];

const viewports=[
  {name:'390',width:390,height:844},
  {name:'430',width:430,height:932},
  {name:'768',width:768,height:1024},
];

async function ensureLoggedIn(page){
  await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:20000});
  await page.waitForTimeout(800);
  if(await page.locator('input[type=email]').count()){
    await page.fill('input[type=email]',email);
    await page.fill('input[type=password]',password);
    await page.click('button[type=submit]');
    await page.waitForSelector('.app-shell,.page-heading,.kpis',{timeout:20000});
    await page.waitForTimeout(500);
  }
}

async function shot(page,label,vp){
  await page.screenshot({path:join(out,`${label}-${vp}-vp.png`),fullPage:false});
  if(['overview','projects','timesheets','safety','calendar','more'].includes(label)&&vp==='390'){
    await page.screenshot({path:join(out,`${label}-${vp}-full.png`),fullPage:true});
  }
}

const browser=await chromium.launch();
try{
  for(const vp of viewports){
    const context=await browser.newContext({
      viewport:{width:vp.width,height:vp.height},
      deviceScaleFactor:2,
      isMobile:vp.width<1024,
      hasTouch:true,
      userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    });
    const page=await context.newPage();
    page.setDefaultTimeout(20000);

    // login screen
    await context.clearCookies();
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('input[type=email],.app-shell',{timeout:20000});
    await page.waitForTimeout(400);
    await shot(page,'login',vp.name);
    console.log('ok',phase,'login',vp.name);

    await ensureLoggedIn(page);

    for(const [label,path] of routes){
      if(label==='login')continue;
      try{
        await page.goto(base+path,{waitUntil:'domcontentloaded'});
        await page.waitForTimeout(900);
        await shot(page,label,vp.name);
        console.log('ok',phase,label,vp.name);
      }catch(e){
        console.error('fail',phase,label,vp.name,e.message.split('\n')[0]);
      }
    }

    // offline chip if present
    try{
      await page.evaluate(()=>{window.dispatchEvent(new Event('offline'));});
      await page.waitForTimeout(400);
      await shot(page,'offline-indicator',vp.name);
      await page.evaluate(()=>{window.dispatchEvent(new Event('online'));});
      console.log('ok',phase,'offline-indicator',vp.name);
    }catch{}

    await context.close();
  }

  // desktop regression
  const desk=await browser.newContext({viewport:{width:1366,height:900}});
  const dpage=await desk.newPage();
  await ensureLoggedIn(dpage);
  for(const [label,path] of [['overview','/'],['projects','/projects'],['timesheets','/timesheets']]){
    await dpage.goto(base+path,{waitUntil:'domcontentloaded'});
    await dpage.waitForTimeout(700);
    await dpage.screenshot({path:join(out,`${label}-1366-vp.png`),fullPage:false});
    console.log('ok',phase,label,'1366');
  }
  await desk.close();
}finally{
  await browser.close();
}
console.log('done',phase,out);
