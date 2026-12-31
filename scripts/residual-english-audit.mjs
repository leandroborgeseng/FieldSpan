#!/usr/bin/env node
/**
 * Residual English scan for pt-BR / es UI.
 * Opens key routes, extracts visible text, fails on common English leftovers.
 * Allowlist: Holdback, GST/HST, WSIB, CAD, and similar Canadian/brand terms.
 *
 * Usage:
 *   SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... FS_LOCALE=pt-BR APP_URL=http://127.0.0.1:3000 \
 *     node scripts/residual-english-audit.mjs
 */
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

const base=process.env.APP_URL||'http://127.0.0.1:3000';
const locale=process.env.FS_LOCALE||'pt-BR';
if(!['pt-BR','es'].includes(locale)){
  console.error('FS_LOCALE must be pt-BR or es');
  process.exit(2);
}

const env=Object.fromEntries(
  readFileSync(new URL('../apps/api/.env',import.meta.url),'utf8')
    .split('\n')
    .filter(l=>l.includes('=')&&!l.startsWith('#'))
    .map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,'')];}),
);
const email=process.env.SEED_ADMIN_EMAIL||env.SEED_ADMIN_EMAIL;
const password=process.env.SEED_ADMIN_PASSWORD||env.SEED_ADMIN_PASSWORD;
const outDir=join('/opt/cursor/artifacts','residual-english-audit');
mkdirSync(outDir,{recursive:true});

const ALLOW=new Set([
  'Holdback','GST/HST','WSIB','CAD','FieldSpan','Open-Meteo','Material','Manual',
  'PO','CO','JPEG','PNG','WebP','PDF','CSV','OK','ID','URL','API','HTTP','SMS','GPS',
  'TOTAL','UNALLOCATED','LABOUR','MATERIALS','EQUIPMENT','SUBCONTRACT','OTHER',
  'EN','PT','ES','⌘K','Esc','Ctrl',
  // Fragments of Canadian province / territory proper nouns
  'Brunswick','Newfoundland','Labrador','Scotia','Edward','Columbia',
  'Territories','Nunavut','Yukon','Ontario','Quebec','Manitoba','Saskatchewan','Alberta',
]);
const ALLOW_PHRASES=[
  /New Brunswick/g,/Nova Scotia/g,/Prince Edward Island/g,/British Columbia/g,
  /Northwest Territories/g,/Newfoundland and Labrador/g,
];

// English-only leftovers (avoid cognates identical in pt/es: total, status, normal, material, manual, error).
const BANNED=[
  'name','manager','summary','open','each','cost','price','project','weekly','save','cancel',
  'new','active','draft','approved','submitted','refresh','elsewhere','planned','provision',
  'recorded','review','assigned','deadlines','week','create','update','delete','search','filter',
  'download','upload','required','invalid','loading','please','try','again','details','record',
  'records','worker','workers','hours','hour','piecework','hourly','timesheet','timesheets',
  'schedule','calendar','overview','settings','finance','approvals','users','clients','equipment',
  'suppliers','documents','qualifications','locations','crews','tasks','rates','budget','purchase',
  'invoice','invoices','summarise','summarize','gross','awaiting','select','provide','link','already',
  'greater','exceeds','belong','follow','profile','usage','deleting','quantity','found','elsewhere',
];
const BANNED_PHRASES=[
  /projetos name/i,/proyectos name/i,/projetos manager/i,/proyectos manager/i,
  /Weekly .+ summary/i,/Open segurança/i,/Open seguridad/i,
  /Project total/i,/cost \$/i,/price \$/i,/\beach\b.*\bcost\b/i,
  /Record not found/i,/Please fill out/i,
];

const ROUTES=[
  '/projects/new',
  '/weekly',
  '/site',
  '/schedule',
  '/users',
  '/job-costing',
  '/change-orders',
  '/timesheets',
  '/approvals',
  '/settings',
  '/finance',
];

function tokenize(text){
  return text
    .replace(/[^\p{L}\p{N}/.-]+/gu,' ')
    .split(/\s+/)
    .map(t=>t.trim())
    .filter(Boolean);
}

function isBanned(token){
  if(ALLOW.has(token))return false;
  if(ALLOW.has(token.toUpperCase()))return false;
  // Keep codes like CO-001, PO-0001, GST/HST
  if(/^(CO|PO)-\d+$/i.test(token))return false;
  if(/^\d+([.,]\d+)?$/.test(token))return false;
  if(/^\$?\d/.test(token))return false;
  const lower=token.toLowerCase();
  // Allow single-letter / short non-English
  if(lower.length<=2)return false;
  return BANNED.includes(lower);
}

async function login(page){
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
    try{
      await fetch('/api/auth/locale',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({locale:loc})});
    }catch{}
  },locale);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForSelector('.app-shell',{timeout:20000});
}

async function visibleText(page){
  // Chrome-only: headings, nav, labels, buttons, table headers, KPIs, page copy.
  // Skip table/list row bodies (user/seed data often stays English).
  return page.evaluate(()=>{
    const sels=[
      'h1','h2','h3','.page-heading','nav','[class*="nav"]','label','button','th',
      '.kpi','.required-legend','.muted','.back-link','.cache-banner','.success',
      '.state-error','.empty','.card > .card-title','.card-head','[role="status"]',
      '.subnav','aside','.sidebar','.topbar','.command-palette',
    ];
    const parts=[];
    for(const sel of sels){
      for(const el of document.querySelectorAll(sel)){
        const style=getComputedStyle(el);
        if(style.display==='none'||style.visibility==='hidden')continue;
        // Prefer direct text for labels/buttons; full text for headings
        const text=(el.innerText||el.textContent||'').trim();
        if(text)parts.push(text);
      }
    }
    for(const opt of document.querySelectorAll('select option')){
      // Skip province lists (Canadian proper nouns)
      const sel=opt.closest('select');
      const label=(sel?.previousElementSibling?.textContent||sel?.getAttribute('aria-label')||'').toLowerCase();
      if(/province|província|provincia|timezone|fuso/.test(label))continue;
      if(opt.textContent)parts.push(opt.textContent.trim());
    }
    return parts.join('\n');
  });
}

async function firstChangeOrderPath(page){
  await page.goto(base+'/change-orders',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(500);
  const href=await page.locator('a[href^="/change-orders/"]').first().getAttribute('href').catch(()=>null);
  return href;
}

const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const findings=[];
try{
  await login(page);
  const co=await firstChangeOrderPath(page);
  const routes=[...ROUTES];
  if(co)routes.push(co);

  for(const route of routes){
    await page.goto(base+route,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(600);
    let text=await visibleText(page);
    for(const re of ALLOW_PHRASES)text=text.replace(re,'');
    const tokens=tokenize(text);
    const hits=[];
    for(const tok of tokens){
      if(isBanned(tok))hits.push(tok);
    }
    for(const re of BANNED_PHRASES){
      const m=text.match(re);
      if(m)hits.push('phrase:'+m[0]);
    }
    // Unique preserve order
    const uniq=[...new Set(hits)];
    if(uniq.length){
      findings.push({route,hits:uniq,sample:text.slice(0,400)});
    }
    writeFileSync(join(outDir,`${locale}${route.replaceAll('/','-')||'-root'}.txt`),text);
  }
}finally{
  await browser.close();
}

writeFileSync(join(outDir,`findings-${locale}.json`),JSON.stringify(findings,null,2));
if(findings.length){
  console.error(`[residual-english] ${locale}: ${findings.length} route(s) with English leftovers:`);
  for(const f of findings){
    console.error(`  ${f.route}: ${f.hits.slice(0,20).join(', ')}`);
  }
  process.exit(1);
}
console.log(`[residual-english] ${locale}: scanned ${ROUTES.length}+ routes; flagged 0`);
