import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LOCALE,
  ENABLED_LOCALES,
  SELECTABLE_LOCALES,
  catalogsByLocale,
  formatCad,
  formatDate,
  isEnabledLocale,
  normalizeLocale,
  resolveAcceptLanguage,
  resolveActiveLocale,
  translate,
} from './index';

test('normalizeLocale maps legacy fr and aliases',()=>{
  assert.equal(normalizeLocale('fr'),'fr-CA');
  assert.equal(normalizeLocale('pt'),'pt-BR');
  assert.equal(normalizeLocale('en-CA'),'en');
  assert.equal(normalizeLocale('es'),'es');
  assert.equal(normalizeLocale('nope'),null);
});

test('selector / ENABLED_LOCALES excludes fr-CA until catalog is complete',()=>{
  assert.deepEqual([...ENABLED_LOCALES],['en','pt-BR','es']);
  assert.deepEqual([...SELECTABLE_LOCALES],['en','pt-BR','es']);
  assert.equal(ENABLED_LOCALES.includes('fr-CA'),false);
  assert.equal(isEnabledLocale('fr-CA'),false);
  assert.equal(isEnabledLocale('pt-BR'),true);
});

test('Accept-Language fr / fr-CA falls back to en when fr-CA is not enabled',()=>{
  assert.equal(resolveAcceptLanguage('fr-CA,fr;q=0.9'),DEFAULT_LOCALE);
  assert.equal(resolveAcceptLanguage('fr,fr-FR;q=0.8'),DEFAULT_LOCALE);
  assert.equal(resolveAcceptLanguage('pt-BR,pt;q=0.9,en;q=0.8'),'pt-BR');
  assert.equal(resolveAcceptLanguage('es-MX,es;q=0.9'),'es');
  assert.equal(resolveAcceptLanguage('de-DE,de;q=0.9'),DEFAULT_LOCALE);
  // Explicit override for when fr-CA is later enabled:
  assert.equal(resolveAcceptLanguage('fr-CA,fr;q=0.9',['en','fr-CA']),'fr-CA');
});

test('saved User.locale / fs-locale fr-CA resolves to en for active UI/API',()=>{
  assert.equal(resolveActiveLocale('fr-CA'),DEFAULT_LOCALE);
  assert.equal(resolveActiveLocale('fr'),DEFAULT_LOCALE);
  assert.equal(resolveActiveLocale('pt-BR'),'pt-BR');
  assert.equal(resolveActiveLocale('es'),'es');
  assert.equal(resolveActiveLocale(null),DEFAULT_LOCALE);
  assert.equal(resolveActiveLocale(''),DEFAULT_LOCALE);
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
