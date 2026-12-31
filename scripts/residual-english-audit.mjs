#!/usr/bin/env node
/**
 * Residual English scan for pt-BR / es UI.
 * Derives routes from the SPA nav + domain resources, visits list/new/detail
 * screens, opens the command palette and shortcut map, inspects /audit rows,
 * select options, table/list copy, and flags raw UPPER_SNAKE / kebab-case enums.
 *
 * Usage:
 *   SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... FS_LOCALE=pt-BR APP_URL=http://127.0.0.1:3000 \
 *     node scripts/residual-english-audit.mjs
 */
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname=dirname(fileURLToPath(import.meta.url));
const root=join(__dirname,'..');
const base=process.env.APP_URL||'http://127.0.0.1:3000';
const locale=process.env.FS_LOCALE||'pt-BR';
if(!['pt-BR','es'].includes(locale)){
  console.error('FS_LOCALE must be pt-BR or es');
  process.exit(2);
}

const env=Object.fromEntries(
  readFileSync(join(root,'apps/api/.env'),'utf8')
    .split('\n')
    .filter(l=>l.includes('=')&&!l.startsWith('#'))
    .map(l=>{const i=l.indexOf('=');return [l.slice(0,i),l.slice(i+1).replace(/^"|"$/g,'')];}),
);
const email=process.env.SEED_ADMIN_EMAIL||env.SEED_ADMIN_EMAIL;
const password=process.env.SEED_ADMIN_PASSWORD||env.SEED_ADMIN_PASSWORD;
const outDir=join(process.env.RESIDUAL_OUT||'/opt/cursor/artifacts/residual-english-audit');
mkdirSync(outDir,{recursive:true});

/** Parse SPA nav paths + domain resources → full route list. */
function deriveRoutes(){
  const fieldspan=readFileSync(join(root,'apps/web/components/fieldspan.tsx'),'utf8');
  const domain=readFileSync(join(root,'packages/domain/src/index.ts'),'utf8');
  const paths=new Set();
  for(const m of fieldspan.matchAll(/path:'(\/[^']*)'/g))paths.add(m[1]||'/');
  // Domain resource keys (list + /new)
  const resources=[];
  for(const m of domain.matchAll(/^\s+(?:'([\w-]+)'|([\w-]+)):\{title:/gm)){
    resources.push(m[1]||m[2]);
  }
  for(const r of resources){
    paths.add('/'+r);
    paths.add('/'+r+'/new');
  }
  // Extra workspace routes referenced by the router
  for(const extra of ['/approvals','/job-costing','/weekly','/board','/more','/offline']){
    paths.add(extra);
  }
  return [...paths].sort((a,b)=>a.localeCompare(b));
}

const ALLOW=new Set([
  'Holdback','GST/HST','WSIB','CAD','FieldSpan','Open-Meteo','Material','Manual',
  'PO','CO','JPEG','PNG','WebP','PDF','CSV','OK','ID','URL','API','HTTP','SMS','GPS',
  'TOTAL','UNALLOCATED','LABOUR','MATERIALS','EQUIPMENT','SUBCONTRACT','OTHER',
  'EN','PT','ES','⌘K','Esc','Ctrl','Imperial','JHA','APR','ATS',
  'Brunswick','Newfoundland','Labrador','Scotia','Edward','Columbia',
  'Territories','Nunavut','Yukon','Ontario','Quebec','Manitoba','Saskatchewan','Alberta',
]);
const ALLOW_PHRASES=[
  /New Brunswick/g,/Nova Scotia/g,/Prince Edward Island/g,/British Columbia/g,
  /Northwest Territories/g,/Newfoundland and Labrador/g,
  /Open-Meteo/gi,
  // Seed / demo entity names (English by design in fixtures)
  /Prepare next floor/gi,/Field worker/gi,/Modal cancel keep/gi,/Modal delete unused/gi,
  /Building Supply/gi,/Main building/gi,/Cedar Quay/gi,/Corridor C-\d+/gi,
  /Daily log photo/gi,/Harbour East/gi,/north elevation/gi,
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
  'photo','metric','building','floor','export','linked','amount','work','unit','sheet','box','bag',
  'drawing','certificate','report','other','then','linear','login','seed','demo',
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
  /documentos type/i,/documentos tipo/i,
  /\bg then\b/i,
  /Novo equipe/i,/Nuevo cuadrilla/i,/Novo taxa/i,/Nuevo tarifa/i,
  /Novo ordem/i,/Nuevo orden/i,/Novo bitácora/i,/Nuevo bitácora/i,
  /Ordered → Part Received/i,/Part Received/i,
  // Number disagreement: "1" + plural noun (must use one-form)
  /\b1 apontamentos\b/i,/\b1 ordens de compra\b/i,/\b1 OAs\b/,
  /\b1 tarefas atrasadas\b/i,/\b1 pedidos enviados\b/i,/\b1 lançamentos\b/i,
  /\b1 projetos perto\b/i,/\b1 dias\b/i,/\b1 selecionados\b/i,/\b1 pendentes\b/i,
  /\b1 unidades\b/i,
  /\b1 hojas de horas\b/i,/\b1 órdenes de compra\b/i,/\b1 tareas atrasadas\b/i,
  /\b1 entradas\b/i,/\b1 proyectos cerca\b/i,/\b1 días\b/i,
  /\b1 seleccionados\b/i,/\b1 pendientes\b/i,/\b1 requieren atención\b/i,
];

/** Known English enum / unit tokens that must never appear raw in pt-BR/es. */
const RAW_ENUM_WORDS=new Set([
  'Photo','Drawing','Certificate','Report','Other','Building','Floor','Unit',
  'Metric','each','sheet','box','bag','hour','LOGIN','CREATE','UPDATE','PHOTO',
  'DELETE','EXPORT','EXPORT_CSV','EXPORT_PDF','SEED_DEMO','PASSWORD_CHANGED',
  'ORDERED','PART_RECEIVED','SUBMITTED','APPROVED','DRAFT','RECEIVED','HOURLY','PIECEWORK',
]);
// Imperial stays English (Canadian construction) — listed in ALLOW.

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

/** Flag raw UPPER_SNAKE_CASE and kebab-case resource/enum tokens in visible copy. */
function rawEnumHits(text){
  const hits=[];
  // UPPER_SNAKE actions / statuses
  for(const m of text.matchAll(/\b([A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+)\b/g)){
    if(ALLOW.has(m[1]))continue;
    if(['GST_HST'].includes(m[1]))continue;
    hits.push('raw:'+m[1]);
  }
  // kebab-case resource keys commonly leaked in /audit
  for(const m of text.matchAll(/\b([a-z]+(?:-[a-z]+)+)\b/g)){
    const v=m[1];
    if(['pt-br','en-ca','fr-ca','open-meteo','text-link'].includes(v))continue;
    if(/^(purchase-orders|cost-codes|daily-logs|change-orders|material-usage|work-orders|job-costing)$/.test(v)){
      hits.push('raw:'+v);
    }
  }
  // Known English option labels
  for(const word of RAW_ENUM_WORDS){
    const re=new RegExp('(?:^|[^\\p{L}])'+word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:[^\\p{L}]|$)','u');
    if(re.test(text))hits.push('enum:'+word);
  }
  // units with space
  if(/\blinear ft\b/i.test(text))hits.push('enum:linear ft');
  if(/\bsq ft\b/i.test(text))hits.push('enum:sq ft');
  if(/\bSEED DEMO\b/.test(text))hits.push('enum:SEED DEMO');
  if(/\bCommon area\b/.test(text))hits.push('enum:Common area');
  return hits;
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

/** Visible copy + placeholders + options + aria-label + title (+ tables / cards). */
async function harvestCopy(page,{includePalette=false,includeShortcuts=false}={}){
  if(includePalette){
    await page.keyboard.press('Control+KeyK');
    await page.waitForSelector('.cmdk, [role=dialog]',{timeout:5000}).catch(()=>{});
    await page.waitForTimeout(300);
  }
  if(includeShortcuts){
    // Open shortcuts from palette help or '?'
    const help=page.locator('.cmdk-item',{hasText:/atalhos|atajos|shortcuts/i}).first();
    if(await help.count()){
      await help.click();
    }else{
      await page.keyboard.press('Escape').catch(()=>{});
      await page.keyboard.press('?');
    }
    await page.waitForSelector('.shortcuts-map, [aria-label*="atalho" i], [aria-label*="atajo" i], [aria-label*="shortcut" i]',{timeout:5000}).catch(()=>{});
    await page.waitForTimeout(300);
  }
  return page.evaluate(()=>{
    const parts=[];
    const push=(s)=>{const t=(s||'').trim();if(t)parts.push(t);};
    const sels=[
      'h1','h2','h3','.page-heading','nav','[class*="nav"]','label','button','th','td',
      '.kpi','.required-legend','.muted','.back-link','.cache-banner','.success',
      '.state-error','.empty','.card > .card-title','.card-head','[role="status"]',
      '.subnav','aside','.sidebar','.topbar','.cmdk','.cmdk-item','.cmdk-empty','.cmdk-foot',
      '[role=dialog]','[role=option]','[role=listbox]','.mobile-card','.mobile-card-row1',
      '.mobile-card-row2','.mobile-card-row3','.badge','.shortcuts-map','kbd',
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
      const label=(sel?.previousElementSibling?.textContent||sel?.getAttribute('aria-label')||sel?.closest('label')?.textContent||'').toLowerCase();
      if(/province|província|provincia|timezone|fuso/.test(label))continue;
      const val=(opt.value||'').trim();
      if(!val)continue;
      if(val.length>24||/^c[a-z0-9]{20,}$/i.test(val)||/^[0-9a-f-]{24,}$/i.test(val))continue;
      const text=(opt.textContent||'').trim();
      if(/—/.test(text)||/\bModal (cancel|delete)\b/i.test(text))continue;
      if(/\b(Building Supply|Main building|Field worker|Prepare next floor)\b/i.test(text))continue;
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
  for(const h of rawEnumHits(cleaned))hits.push(h);
  const uniq=[...new Set(hits)];
  if(uniq.length){
    findings.push({route,hits:uniq,sample:cleaned.slice(0,600)});
  }
  const safe=route.replaceAll('/','-').replaceAll('#','-')||'-root';
  writeFileSync(join(outDir,`${locale}${safe}.txt`),text);
}

async function firstDetailPath(page,listPath){
  await page.goto(base+listPath,{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(400);
  const href=await page.locator(`a[href^="${listPath}/"]`).first().getAttribute('href').catch(()=>null);
  return href;
}

const ROUTES=deriveRoutes();
writeFileSync(join(outDir,`routes-derived.json`),JSON.stringify(ROUTES,null,2));

const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1366,height:768}});
const findings=[];
let scanned=0;
try{
  await login(page);
  const detailExtras=[];
  for(const list of ['/change-orders','/purchase-orders','/materials','/documents','/audit']){
    if(list==='/audit')continue;
    const href=await firstDetailPath(page,list);
    if(href&&!href.endsWith('/new'))detailExtras.push(href);
  }
  const routes=[...new Set([...ROUTES,...detailExtras])];

  for(const route of routes){
    await page.goto(base+route,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(450);
    // Skip soft 404 / forbidden shells without content
    const text=await harvestCopy(page,{includePalette:false});
    scanText(route,text,findings);
    scanned++;
  }

  // Command palette
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.app-shell',{timeout:15000});
  const paletteText=await harvestCopy(page,{includePalette:true});
  scanText('/#palette',paletteText,findings);
  scanned++;
  writeFileSync(join(outDir,`${locale}-palette.txt`),paletteText);

  // Shortcuts map
  const shortcutsText=await harvestCopy(page,{includePalette:true,includeShortcuts:true});
  scanText('/#shortcuts',shortcutsText,findings);
  scanned++;
  writeFileSync(join(outDir,`${locale}-shortcuts.txt`),shortcutsText);
  await page.keyboard.press('Escape').catch(()=>{});
  await page.keyboard.press('Escape').catch(()=>{});
}finally{
  await browser.close();
}

writeFileSync(join(outDir,`findings-${locale}.json`),JSON.stringify(findings,null,2));
if(findings.length){
  console.error(`[residual-english] ${locale}: ${findings.length} route(s) with English leftovers (derived ${ROUTES.length} routes):`);
  for(const f of findings){
    console.error(`  ${f.route}: ${f.hits.slice(0,30).join(', ')}`);
  }
  process.exit(1);
}
console.log(`[residual-english] ${locale}: scanned ${scanned} views (derived routes + palette + shortcuts); flagged 0`);
