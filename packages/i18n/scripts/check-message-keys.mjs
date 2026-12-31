#!/usr/bin/env node
/**
 * Fails when pt-BR or es diverge from en (missing or orphan keys).
 * fr-CA is partial by design and is not checked for full parity.
 */
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=join(dirname(fileURLToPath(import.meta.url)),'..','src','messages');
const en=JSON.parse(readFileSync(join(root,'en.json'),'utf8'));
const required=['pt-BR','es'];
let failed=false;
const enKeys=new Set(Object.keys(en));
for(const locale of required){
  const dict=JSON.parse(readFileSync(join(root,locale+'.json'),'utf8'));
  const keys=new Set(Object.keys(dict));
  const missing=[...enKeys].filter(k=>!keys.has(k));
  const orphan=[...keys].filter(k=>!enKeys.has(k));
  if(missing.length||orphan.length){
    failed=true;
    console.error(`[i18n] ${locale}: missing=${missing.length} orphan=${orphan.length}`);
    if(missing.length)console.error('  missing sample:',missing.slice(0,20).join(', '));
    if(orphan.length)console.error('  orphan sample:',orphan.slice(0,20).join(', '));
  }else{
    console.log(`[i18n] ${locale}: OK (${keys.size} keys)`);
  }
}
if(failed)process.exit(1);
console.log(`[i18n] en source of truth: ${enKeys.size} keys`);
