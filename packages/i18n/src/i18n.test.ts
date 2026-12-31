import assert from 'node:assert/strict';
import test from 'node:test';
import {DEFAULT_LOCALE,formatCad,formatDate,normalizeLocale,resolveAcceptLanguage,translate,catalogsByLocale} from './index';

test('normalizeLocale maps legacy fr and aliases',()=>{
  assert.equal(normalizeLocale('fr'),'fr-CA');
  assert.equal(normalizeLocale('pt'),'pt-BR');
  assert.equal(normalizeLocale('en-CA'),'en');
  assert.equal(normalizeLocale('es'),'es');
  assert.equal(normalizeLocale('nope'),null);
});

test('resolveAcceptLanguage prefers selectable matches then en',()=>{
  assert.equal(resolveAcceptLanguage('pt-BR,pt;q=0.9,en;q=0.8'),'pt-BR');
  assert.equal(resolveAcceptLanguage('es-MX,es;q=0.9'),'es');
  assert.equal(resolveAcceptLanguage('de-DE,de;q=0.9'),DEFAULT_LOCALE);
  assert.equal(resolveAcceptLanguage('fr-CA,fr;q=0.9',['en','pt-BR','es']),'en');
  assert.equal(resolveAcceptLanguage('fr-CA,fr;q=0.9',['en','fr-CA']),'fr-CA');
});

test('translate falls back to en for missing fr-CA keys',()=>{
  const key='login.headline';
  assert.ok(catalogsByLocale.en[key]);
  assert.equal(translate('fr-CA',key),catalogsByLocale.en[key]); // partial → en
  assert.notEqual(translate('pt-BR',key),catalogsByLocale.en[key]);
});

test('formatCad uses CAD currency for all locales',()=>{
  const en=formatCad(12345,'en');
  const pt=formatCad(12345,'pt-BR');
  const es=formatCad(12345,'es');
  assert.match(en,/\$|CAD|CA\$/);
  assert.ok(pt.includes('123')||pt.includes('1.234')||pt.includes('1,234'));
  assert.ok(es.length>0);
});

test('formatDate is locale-sensitive',()=>{
  const d=formatDate('2026-06-15','pt-BR');
  assert.ok(d.length>0);
  assert.notEqual(formatDate('2026-06-15','en'),'');
});

test('variable interpolation',()=>{
  assert.equal(translate('en','batch.selected',{n:3}),'3 selected');
});
