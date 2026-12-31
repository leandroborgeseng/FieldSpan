#!/usr/bin/env node
/**
 * Residual English scan for pt-BR / es UI.
 * Visits all primary routes + /new forms, opens the command palette,
 * and inspects visible text, placeholders, select options, aria-label and title.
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
const outDir=join(process.env.RESIDUAL_OUT||'/opt/cursor/artifacts/residual-english-audit');
mkdirSync(outDir,{recursive:true});

const ALLOW=new Set([
  'Holdback','GST/HST','WSIB','CAD','FieldSpan','Open-Meteo','Material','Manual',
  'PO','CO','JPEG','PNG','WebP','PDF','CSV','OK','ID','URL','API','HTTP','SMS','GPS',
  'TOTAL','UNALLOCATED','LABOUR','MATERIALS','EQUIPMENT','SUBCONTRACT','OTHER',
  'EN','PT','ES','⌘K','Esc','Ctrl','Imperial','JHA','APR',
  'Brunswick','Newfoundland','Labrador','Scotia','Edward','Columbia',
  'Territories','Nunavut','Yukon','Ontario','Quebec','Manitoba','Saskatchewan','Alberta',
]);
const ALLOW_PHRASES=[
  /New Brunswick/g,/Nova Scotia/g,/Prince Edward Island/g,/British Columbia/g,
  /Northwest Territories/g,/Newfoundland and Labrador/g,
  /Open-Meteo/gi,
];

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
  'deliveries','queued','ordered','appear','here','today','completed','occurrence','reason','source',
  'caption','lead','trade','navigate','help','keyboard','shortcuts','delivery','activities','weather',
  'photo','metric','building','floor','export','linked','amount','work','unit','overview','approvals',
];
const BANNED_PHRASES=[
  /projetos name/i,/proyectos name/i,/projetos manager/i,/proyectos manager/i,
  /Weekly .+ summary/i,/Open segurança/i,/Open seguridad/i,
  /Project total/i,/cost \$/i,/price \$/i,/\beach\b.*\bcost\b/i,
  /Record not found/i,/Please fill out/i,
  /No deliveries queued/i,/or ordered POs appear here/i,
  /Today.?s tasks/i,/Hoy.?s tareas/i,/Hoje.?s tarefas/i,
  /Obrigatório delivery/i,/Obligatorio delivery/i,
  /Atividades completed/i,/Actividades completed/i,
  /occurrence reason/i,/Clima source/i,/Foto caption/i,/Photo caption/i,
  /Equipe lead/i,/Ofício code/i,/Orçado amount/i,/Work calendário/i,/Work calendario/i,
  /Go to Overview/i,/New timesheet/i,/Keyboard shortcuts/i,
  /\bNavigate\b/i,/\bCreate\b(?! .+)/,/^\s*Help\s*$/i,
  /EXPORT CSV/i,/EXPORT PDF/i,
];

const ROUTES=[
  '/',
  '/site',
  '/projects/new',
  '/purchase-orders/new',
  '/daily-logs/new',
  '/timesheets/new',
  '/cost-codes/new',
  '/change-orders/new',
  '/safety/new',
  '/crews',
  '/rates',
  '/calendar',
  '/weekly',
  '/schedule',
  '/users',
  '/job-costing',
  '/change-orders',
  '/timesheets',
  '/approvals',
  '/settings',
  '/finance',
  '/locations',
  '/audit',
  '/projects',
  '/purchase-orders',
  '/daily-logs',
  '/tasks',
  '/safety',
  '/materials',
  '/suppliers',
  '/workers',
  '/clients',
  '/documents',
  '/qualifications',
  '/insights',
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
  if(/^(CO|PO)-\d+$/i.test(token))return false;
  if(/^\d+([.,]\d+)?$/.test(token))return false;
  if(/^\$?\d/.test(token))return false;
  const lower=token.toLowerCase();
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

/** Visible copy + placeholders + options + aria-label + title across the page (and open palette). */
async function harvestCopy(page,{includePalette=false}={}){
  if(includePalette){
    await page.keyboard.press('Control+KeyK');
    await page.waitForSelector('.cmdk, [role=dialog]',{timeout:5000}).catch(()=>{});
    await page.waitForTimeout(300);
  }
  return page.evaluate(()=>{
    const parts=[];
    const push=(s)=>{const t=(s||'').trim();if(t)parts.push(t);};
    const sels=[
      'h1','h2','h3','.page-heading','nav','[class*="nav"]','label','button','th',
      '.kpi','.required-legend','.muted','.back-link','.cache-banner','.success',
      '.state-error','.empty','.card > .card-title','.card-head','[role="status"]',
      '.subnav','aside','.sidebar','.topbar','.cmdk','.cmdk-item','.cmdk-empty','.cmdk-foot',
      '[role=dialog]','[role=option]','[role=listbox]',
    ];
    for(const sel of sels){
      for(const el of document.querySelectorAll(sel)){
        const style=getComputedStyle(el);
        if(style.display==='none'||style.visibility==='hidden')continue;
        push(el.innerText||el.textContent||'');
      }
    }
    for(const el of document.querySelectorAll('input,textarea,select,button,[aria-label],[title],placeholder')){
      const style=getComputedStyle(el);
      if(style.display==='none'||style.visibility==='hidden')continue;
      push(el.getAttribute('placeholder'));
      push(el.getAttribute('aria-label'));
      push(el.getAttribute('title'));
    }
    for(const opt of document.querySelectorAll('select option')){
      const sel=opt.closest('select');
      const label=(sel?.previousElementSibling?.textContent||sel?.getAttribute('aria-label')||'').toLowerCase();
      if(/province|província|provincia|timezone|fuso/.test(label))continue;
      const val=(opt.value||'').trim();
      // Skip empty + record references (cuid / long opaque ids). Keep enum choices (ACTIVE, Metric, Building…).
      if(!val)continue;
      if(val.length>24||/^c[a-z0-9]{20,}$/i.test(val)||/^[0-9a-f-]{24,}$/i.test(val))continue;
      const text=(opt.textContent||'').trim();
      // Seed/demo entity labels often use "CODE — English description"
      if(/—/.test(text)||/\bModal (cancel|delete)\b/i.test(text))continue;
      if(/\b(Building Supply|Main building)\b/i.test(text))continue;
      push(text);
    }
    return parts.join('\n');
  });
}

function scanText(route,text,findings){
  let cleaned=text;
  for(const re of ALLOW_PHRASES)cleaned=cleaned.replace(re,'');
  const tokens=tokenize(cleaned);
  const hits=[];
  for(const tok of tokens){
    if(isBanned(tok))hits.push(tok);
  }
  for(const re of BANNED_PHRASES){
    const m=cleaned.match(re);
    if(m)hits.push('phrase:'+m[0]);
  }
  const uniq=[...new Set(hits)];
  if(uniq.length){
    findings.push({route,hits:uniq,sample:cleaned.slice(0,500)});
  }
  const safe=route.replaceAll('/','-')||'-root';
  writeFileSync(join(outDir,`${locale}${safe}${route.includes('palette')?'':''}.txt`),text);
}

async function firstDetailPath(page,listPath){
  await page.goto(base+listPath,{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(400);
  const href=await page.locator(`a[href^="${listPath}/"]`).first().getAttribute('href').catch(()=>null);
  return href;
}

const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const findings=[];
let scanned=0;
try{
  await login(page);
  const co=await firstDetailPath(page,'/change-orders');
  const routes=[...ROUTES];
  if(co)routes.push(co);

  for(const route of routes){
    await page.goto(base+route,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(500);
    const text=await harvestCopy(page,{includePalette:false});
    scanText(route,text,findings);
    scanned++;
  }

  // Full command palette (Ctrl+K)
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.app-shell',{timeout:15000});
  const paletteText=await harvestCopy(page,{includePalette:true});
  scanText('/#palette',paletteText,findings);
  scanned++;
  writeFileSync(join(outDir,`${locale}-palette.txt`),paletteText);
  // Close palette
  await page.keyboard.press('Escape').catch(()=>{});
}finally{
  await browser.close();
}

writeFileSync(join(outDir,`findings-${locale}.json`),JSON.stringify(findings,null,2));
if(findings.length){
  console.error(`[residual-english] ${locale}: ${findings.length} route(s) with English leftovers:`);
  for(const f of findings){
    console.error(`  ${f.route}: ${f.hits.slice(0,25).join(', ')}`);
  }
  process.exit(1);
}
console.log(`[residual-english] ${locale}: scanned ${scanned} views (routes + palette); flagged 0`);
