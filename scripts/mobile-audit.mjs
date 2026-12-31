/**
 * FS-M-1/3/4/5/24 mobile acceptance probes.
 * Usage: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... node scripts/mobile-audit.mjs
 */
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';

const base=process.env.APP_URL||'http://127.0.0.1:3000';
const email=process.env.SEED_ADMIN_EMAIL;
const password=process.env.SEED_ADMIN_PASSWORD;
const routes=['/','/site','/projects','/workers','/timesheets','/timesheets/new','/tasks','/board','/calendar','/safety','/safety/new','/daily-logs','/daily-logs/new','/change-orders','/change-orders/new','/cost-codes','/cost-codes/new','/job-costing','/settings','/users','/more','/approvals','/offline'];
const viewports=[{w:390,h:844},{w:430,h:932}];
const report={fsM1:[],fsM3:[],fsM3Focus:[],fsM4:[],fsM5:[],fsM24:[],ok:true};

const browser=await chromium.launch();
for(const vp of viewports){
  const context=await browser.newContext({viewport:{width:vp.w,height:vp.h},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const page=await context.newPage();
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  if(await page.locator('input[type=email]').count()){
    await page.fill('input[type=email]',email);
    await page.fill('input[type=password]',password);
    await page.click('button[type=submit]');
    await page.waitForSelector('.app-shell',{timeout:20000});
  }
  if(process.env.FS_LOCALE){
    await page.evaluate(async loc=>{
      localStorage.setItem('fs-locale',loc);
      try{await fetch('/api/auth/locale',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({locale:loc})});}catch{}
    },process.env.FS_LOCALE);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForTimeout(400);
  }
  for(const route of routes){
    await page.goto(base+route,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(700);

    // Open mobile sidebar on shell routes to measure expand targets / captions
    if(route!=='/offline'&&await page.locator('.mobile-menu').count()){
      await page.locator('.mobile-menu').click().catch(()=>{});
      await page.waitForTimeout(300);
    }

    const scroll=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));
    const m1=scroll.sw<=scroll.cw;
    report.fsM1.push({vp:vp.w,route,...scroll,ok:m1});
    if(!m1)report.ok=false;

    const small=await page.evaluate(()=>{
      const nodes=[...document.querySelectorAll('a,button,input,select,textarea,[role=button],label.checkbox-field')];
      return nodes.filter(el=>{
        const r=el.getBoundingClientRect();
        if(r.width===0||r.height===0)return false;
        const style=getComputedStyle(el);
        if(style.visibility==='hidden'||style.display==='none')return false;
        return r.width<44||r.height<44;
      }).map(el=>({tag:el.tagName,cls:el.className?.toString?.().slice?.(0,40)||'',text:(el.innerText||el.getAttribute('aria-label')||'').slice(0,40),w:Math.round(el.getBoundingClientRect().width),h:Math.round(el.getBoundingClientRect().height)}));
    });
    report.fsM3.push({vp:vp.w,route,count:small.length,samples:small.slice(0,8)});
    if(small.length)report.ok=false;

    const focusTargets=await page.evaluate(()=>{
      const measure=sel=>[...document.querySelectorAll(sel)].map(el=>{
        const r=el.getBoundingClientRect();
        const style=getComputedStyle(el);
        return {sel,text:(el.innerText||el.getAttribute('aria-label')||'').slice(0,40),w:r.width,h:r.height,visible:r.width>0&&r.height>0&&style.display!=='none'&&style.visibility!=='hidden'};
      }).filter(x=>x.visible);
      return [
        ...measure('.subnav > a, .subnav > button'),
        ...measure('.nav-line > button'),
        ...measure('a.attachment'),
        ...measure('.sidebar-brand a'),
      ].map(x=>({...x,ok:x.w>=44&&x.h>=44}));
    });
    const focusBad=focusTargets.filter(x=>!x.ok);
    report.fsM3Focus.push({vp:vp.w,route,targets:focusTargets,bad:focusBad.length});
    if(focusBad.length)report.ok=false;

    const fonts=await page.evaluate(()=>[...document.querySelectorAll('input,select,textarea')].map(el=>{
      const size=parseFloat(getComputedStyle(el).fontSize);
      return {tag:el.tagName,size};
    }).filter(x=>x.size<16));
    report.fsM4.push({vp:vp.w,route,count:fonts.length,samples:fonts.slice(0,5)});
    if(fonts.length)report.ok=false;

    const tinyText=await page.evaluate(()=>{
      const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT);
      const bad=[];
      while(walk.nextNode()){
        const el=walk.currentNode;
        if(!(el instanceof HTMLElement))continue;
        const style=getComputedStyle(el);
        if(style.display==='none'||style.visibility==='hidden')continue;
        const r=el.getBoundingClientRect();
        if(r.width===0||r.height===0)continue;
        // Only leaf-ish text carriers
        const text=(el.childNodes.length&&[...el.childNodes].every(n=>n.nodeType===3||(n.nodeType===1&&['SPAN','B','STRONG','SMALL','SVG','PATH'].includes(n.nodeName))))?el.innerText.trim():'';
        if(!text)continue;
        const size=parseFloat(style.fontSize);
        if(size>0&&size<12)bad.push({tag:el.tagName,cls:el.className?.toString?.().slice?.(0,48)||'',text:text.slice(0,40),size});
      }
      return bad.slice(0,20);
    });
    report.fsM24.push({vp:vp.w,route,count:tinyText.length,samples:tinyText.slice(0,8)});
    if(tinyText.length)report.ok=false;

    if(await page.locator('.mobile-overlay').count()){
      await page.locator('.mobile-overlay').click().catch(()=>{});
    }

    if(vp.w===390&&route!=='/offline'){
      const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
      const bad=axe.violations.filter(v=>v.impact==='serious'||v.impact==='critical');
      report.fsM5.push({route,serious:bad.length,ids:bad.map(v=>v.id)});
      if(bad.length)report.ok=false;
    }
  }
  await context.close();
}
await browser.close();
mkdirSync('/opt/cursor/artifacts',{recursive:true});
const out=join('/opt/cursor/artifacts','mobile-audit.json');
writeFileSync(out,JSON.stringify(report,null,2));
console.log(JSON.stringify({
  ok:report.ok,
  fsM1Fails:report.fsM1.filter(x=>!x.ok).length,
  fsM3Fails:report.fsM3.filter(x=>x.count).length,
  fsM3FocusFails:report.fsM3Focus.filter(x=>x.bad).length,
  fsM4Fails:report.fsM4.filter(x=>x.count).length,
  fsM5Fails:report.fsM5.filter(x=>x.serious).length,
  fsM24Fails:report.fsM24.filter(x=>x.count).length,
  out,
},null,2));
if(!report.ok)process.exitCode=1;
