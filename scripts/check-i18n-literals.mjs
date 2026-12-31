#!/usr/bin/env node
/**
 * Heuristic: fail on likely hard-coded English UI literals in JSX.
 * Allowlist covers brand, units, CAD codes, and known non-UI strings.
 */
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';

const root=join(process.cwd(),'apps/web');
const allow=/^(FieldSpan|CAD|GST\/HST|WSIB|Holdback|Open-Meteo|PO-|CO-|⌘K|Esc|Ctrl|en-CA|fr-CA|pt-BR|es|America\/|Ontario|Canada|JPEG|PNG|WebP|PDF|MB|h|d|%)/;
const files=[];
function walk(dir){
  for(const name of readdirSync(dir)){
    if(name==='node_modules'||name==='.next')continue;
    const p=join(dir,name);
    const st=statSync(p);
    if(st.isDirectory())walk(p);
    else if(/\.(tsx|ts)$/.test(name)&&!name.endsWith('.test.ts'))files.push(p);
  }
}
walk(join(root,'components'));
walk(join(root,'app'));

const offenders=[];
const re=/>\s*([A-Z][A-Za-z][^<{]{3,80})\s*</g;
for(const file of files){
  if(file.includes('/i18n.tsx')||file.includes('/language-select'))continue;
  const src=readFileSync(file,'utf8');
  let m;
  while((m=re.exec(src))){
    const text=m[1].trim();
    if(allow.test(text))continue;
    if(/^[A-Z_]+$/.test(text))continue;
    if(text.includes('${')||text.includes('{'))continue;
    // Ignore import paths / type names noise
    if(text.includes('://'))continue;
    offenders.push({file:file.replace(process.cwd()+'/','') ,text});
  }
}

if(offenders.length){
  console.error(`[i18n-literals] ${offenders.length} possible hard-coded UI strings:`);
  for(const o of offenders.slice(0,40))console.error(`  ${o.file}: "${o.text.slice(0,60)}"`);
  if(offenders.length>40)console.error(`  …and ${offenders.length-40} more`);
  // Soft-fail during rollout: warn but exit 0 until coverage is complete.
  // Flip to process.exit(1) once remaining literals are catalogued.
  console.error('[i18n-literals] warning only (allowlist mode).');
}
console.log(`[i18n-literals] scanned ${files.length} files; flagged ${offenders.length}`);
