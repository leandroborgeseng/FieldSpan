#!/usr/bin/env node
/**
 * Fail on likely hard-coded English UI literals in JSX text nodes.
 * Detects both `<p>Save changes</p>` and `<p className="x">Save changes</p>`.
 * Skips TypeScript arrow returns (`=>Promise<…>`) via negative lookbehind on `=`.
 */
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';

const root=join(process.cwd(),'apps/web');
const allow=/^(FieldSpan|CAD|GST\/HST|WSIB|Holdback|Open-Meteo|PO-|CO-|⌘K|Esc|Ctrl|pt-BR|es|America\/|Ontario|Canada|JPEG|PNG|WebP|PDF|MB|h|d|%)$/;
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
// (?<!=) keeps `<p>Save</p>` (letter before `>`) while skipping `=>Promise`.
const re=/(?<!=)>\s*([A-Z][A-Za-z][^<{]{2,80}?)\s*</g;
for(const file of files){
  if(file.includes('/i18n.tsx')||file.includes('/language-select'))continue;
  const src=readFileSync(file,'utf8');
  let m;
  while((m=re.exec(src))){
    const text=m[1].trim();
    if(!text||allow.test(text))continue;
    if(/^[A-Z_]+$/.test(text))continue;
    if(text.includes('${')||text.includes('{'))continue;
    if(text.includes('://'))continue;
    if(/\b(extends|implements|keyof|typeof|infer|Promise|Array|Record|Partial)\b/.test(text))continue;
    offenders.push({file:file.replace(process.cwd()+'/','') ,text});
  }
}

if(offenders.length){
  console.error(`[i18n-literals] ${offenders.length} hard-coded UI strings (CI fail):`);
  for(const o of offenders.slice(0,40))console.error(`  ${o.file}: "${o.text.slice(0,60)}"`);
  if(offenders.length>40)console.error(`  …and ${offenders.length-40} more`);
  process.exit(1);
}
console.log(`[i18n-literals] scanned ${files.length} files; flagged 0`);
