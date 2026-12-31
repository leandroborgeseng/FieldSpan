#!/usr/bin/env node
/** Cycle-3 evidence: screenshots, 404, contract parse, mobile hours, PDFs, axe. */
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const base=process.env.APP_URL||'http://127.0.0.1:3000';
const env=Object.fromEntries(
  readFileSync(new URL('../apps/api/.env',import.meta.url),'utf8')
    .split('\n').filter(l=>l.includes('=')&&!l.startsWith('#'))
    .map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,'')];}),
);
const email=process.env.SEED_ADMIN_EMAIL||env.SEED_ADMIN_EMAIL;
const password=process.env.SEED_ADMIN_PASSWORD||env.SEED_ADMIN_PASSWORD;
const out=join('/opt/cursor/artifacts','i18n-ciclo3');
mkdirSync(out,{recursive:true});

async function login(page,locale){
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('input[type=email], .app-shell',{timeout:20000});
  if(await page.locator('input[type=email]').count()){
    await page.fill('input[type=email]',email);
    await page.fill('input[type=password]',password);
    await page.click('button[type=submit]');
  }
  await page.waitForSelector('.app-shell',{timeout:20000});
  await page.evaluate(async loc=>{
    localStorage.setItem('fs-locale',loc);
    await fetch('/api/auth/locale',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({locale:loc})});
  },locale);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForSelector('.app-shell',{timeout:20000});
}

async function shot(page,name){
  const path=join(out,name);
  await page.screenshot({path,fullPage:false});
  return path;
}

const browser=await chromium.launch({headless:true});
const results={screens:[],checks:[]};
async function newPage(viewport){
  const ctx=await browser.newContext({viewport:viewport||{width:1366,height:768}});
  const page=await ctx.newPage();
  page.__ctx=ctx;
  return page;
}
async function closePage(page){await page.__ctx.close();}


for(const locale of ['pt-BR','es']){
  const page=await newPage({width:1366,height:768});
  await login(page,locale);

  // Find a CO detail
  await page.goto(base+'/change-orders',{waitUntil:'networkidle'});
  await page.waitForTimeout(400);
  const coHref=await page.locator('a[href^="/change-orders/"]').first().getAttribute('href').catch(()=>null);

  const routes=[
    ['projects-new','/projects/new'],
    ['weekly','/weekly'],
    ['site','/site'],
    ['schedule','/schedule'],
    ['users','/users'],
    ['job-costing','/job-costing'],
  ];
  if(coHref)routes.push(['co-detail',coHref]);

  for(const [name,route] of routes){
    await page.goto(base+route,{waitUntil:'networkidle'});
    await page.waitForTimeout(500);
    results.screens.push(await shot(page,`${locale}-1366-${name}.png`));
  }

  // 404
  await page.goto(base+'/projects/does-not-exist',{waitUntil:'networkidle'});
  await page.waitForTimeout(600);
  const body=await page.locator('body').innerText();
  const ok404=locale==='pt-BR'?/Registro não encontrado|Página não encontrada/i.test(body):/Registro no encontrado|Página no encontrada/i.test(body);
  const bad404=/Record not found/i.test(body);
  results.checks.push({locale,check:'404',ok:ok404&&!bad404,sample:body.slice(0,240)});
  if(locale==='pt-BR')results.screens.push(await shot(page,'pt-BR-1366-404.png'));

  // Contract value 1234.56
  await page.goto(base+'/projects/new',{waitUntil:'networkidle'});
  await page.waitForTimeout(400);
  const stamp=Date.now().toString(36);
  await page.locator('#f-name').fill('Ciclo3 '+locale+' '+stamp);
  await page.locator('#f-code').fill('C3'+stamp.slice(-4));
  await page.locator('#f-city').fill('Toronto');
  const contract=page.locator('#f-contractValue');
  await contract.fill('1234.56');
  await page.locator('form').evaluate(f=>f.setAttribute('data-ciclo3','1'));
  // listen for POST
  const postPromise=page.waitForResponse(r=>r.url().includes('/api/records/projects')&&r.request().method()==='POST',{timeout:15000}).catch(()=>null);
  await page.locator('button[type=submit]').click();
  const resp=await postPromise;
  let saved=null;
  if(resp){
    const json=await resp.json().catch(()=>({}));
    saved=json.contractValue??json.data?.contractValue;
    results.checks.push({locale,check:'contract-1234.56',ok:Number(saved)===1234.56,saved,status:resp.status()});
  }else{
    const err=await page.locator('.state-error, [role=alert], .error').innerText().catch(()=>'');
    results.checks.push({locale,check:'contract-1234.56',ok:false,error:err||'no POST'});
  }

  await closePage(page);
}

// Mobile hours card 390
{
  const page=await newPage({width:390,height:844});
  await login(page,'pt-BR');
  // Ensure a 7.5h timesheet exists for locale formatting check
  const opts=await page.request.get(base+'/api/records/timesheets/options');
  const o=await opts.json();
  const projectId=o.projectId?.[0]?.id;
  const workerId=o.workerId?.[0]?.id;
  if(projectId&&workerId){
    await page.request.post(base+'/api/records/timesheets',{data:{data:{projectId,workerId,workDate:new Date().toISOString().slice(0,10),payMode:'HOURLY',hours:7.5,quantity:0,rate:35,notes:'ciclo3'}}});
  }
  await page.goto(base+'/timesheets',{waitUntil:'networkidle'});
  await page.waitForTimeout(800);
  const text=await page.locator('body').innerText();
  const sample=(text.match(/[\d.,]+\s*h/)||[])[0]||'';
  const hasComma=/7,5\s*h/.test(text);
  results.checks.push({check:'mobile-hours-pt',ok:hasComma,sample});
  results.screens.push(await shot(page,'pt-BR-390-timesheet-hours.png'));
  // axe sample
  const axe=await new AxeBuilder({page}).analyze();
  results.checks.push({check:'axe-timesheets-390',ok:axe.violations.length===0,violations:axe.violations.map(v=>v.id)});
  await closePage(page);
}

// PDFs
{
  const page=await newPage();
  await login(page,'pt-BR');
  const list=await page.request.get(base+'/api/records/daily-logs?limit=5');
  const lj=await list.json().catch(()=>({}));
  const id=lj.items?.[0]?.id;
  if(id){
    for(const loc of ['pt-BR','es']){
      const res=await page.request.get(base+'/api/records/daily-logs/'+id+'/pdf?locale='+encodeURIComponent(loc));
      const buf=Buffer.from(await res.body());
      writeFileSync(join(out,`daily-log-${loc}.pdf`),buf);
      results.checks.push({check:'pdf-'+loc,ok:res.ok()&&buf.subarray(0,5).toString()==='%PDF-',bytes:buf.length});
    }
  }else{
    results.checks.push({check:'pdf',ok:false,error:'no daily log'});
  }
  await closePage(page);
}

await browser.close();
writeFileSync(join(out,'results.json'),JSON.stringify(results,null,2));
const failed=results.checks.filter(c=>!c.ok);
console.log(JSON.stringify({screens:results.screens.length,checks:results.checks,failed},null,2));
if(failed.length)process.exit(1);
