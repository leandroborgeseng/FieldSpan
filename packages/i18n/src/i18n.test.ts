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
  parseLocaleNumber,
  resolveAcceptLanguage,
  resolveActiveLocale,
  translate,
  translatePlural,
  errorMessageKey,
} from './index';

/** Values that may stay identical across locales (Canadian terms, brand, units, siglas). */
const IDENTICAL_VALUE_ALLOWLIST=new Set([
  'Holdback','GST/HST','WSIB','CAD','FieldSpan','Open-Meteo','Material','Manual','material',
  'English','Português (Brasil)','Español','Français (Canada)',
  'Status','Offline','Online','Normal','{n} h','PDF','JPEG','PNG','WebP',
  'Imperial',
  '{ts} · {po} · {co}','{overdue} · {open}',
]);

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

test('translatePlural selects one/other via Intl.PluralRules',()=>{
  assert.equal(translatePlural('pt-BR','count.timesheets',1),'1 apontamento');
  assert.equal(translatePlural('pt-BR','count.timesheets',2),'2 apontamentos');
  assert.equal(translatePlural('pt-BR','count.purchaseOrders',1),'1 ordem de compra');
  // pt-BR CLDR: 0 is category "one"
  assert.equal(translatePlural('pt-BR','count.purchaseOrders',0),'0 ordem de compra');
  assert.equal(translatePlural('pt-BR','count.changeOrders',1),'1 OA');
  assert.equal(translatePlural('pt-BR','count.changeOrders',2),'2 OAs');
  assert.equal(translatePlural('es','count.purchaseOrders',1),'1 orden de compra');
  assert.equal(translatePlural('es','count.purchaseOrders',2),'2 órdenes de compra');
  assert.equal(translatePlural('es','count.timesheets',1),'1 hoja de horas');
  assert.equal(translatePlural('es','pdf.co.days',1),'1 día');
  assert.equal(translatePlural('es','pdf.co.days',3),'3 días');
  assert.equal(translatePlural('en','count.timesheets',1),'1 timesheet');
  assert.equal(translatePlural('en','count.timesheets',2),'2 timesheets');
  assert.equal(translatePlural('en','pdf.co.days',1),'1 day');
  assert.equal(translatePlural('en','count.changeOrders',0),'0 COs'); // en: 0 → other
  assert.equal(translatePlural('en','batch.selected',1),'1 selected');
  assert.equal(translatePlural('pt-BR','batch.selected',1),'1 selecionado');
  assert.equal(translatePlural('pt-BR','batch.selected',3),'3 selecionados');
});

test('catalog plurals never render 1 + other-form in en/pt-BR/es',()=>{
  /** Plural stems that must not follow a bare "1 " (number disagreement). */
  const pluralStems=[
    'apontamentos','ordens de compra','OAs','tarefas atrasadas','pedidos enviados',
    'lançamentos','projetos perto','dias','selecionados','pendentes','unidades',
    'timesheets','purchase orders','COs','overdue tasks','submitted orders','entries',
    'projects near','days','units','need attention',
    'hojas de horas','órdenes de compra','tareas atrasadas','pedidos enviados',
    'entradas','proyectos cerca','días','seleccionados','pendientes','unidades',
    'requieren atención',
  ];
  const bad:string[]=[];
  for(const locale of ['en','pt-BR','es'] as const){
    const cat=catalogsByLocale[locale];
    const bases=new Set<string>();
    for(const key of Object.keys(cat)){
      if(key.endsWith('_one')||key.endsWith('_other'))bases.add(key.replace(/_(one|other)$/,''));
    }
    for(const base of bases){
      if(!cat[base+'_one']||!cat[base+'_other'])continue;
      const one=translatePlural(locale,base,1);
      const expected=translate(locale,base+'_one',{n:1});
      if(one!==expected)bad.push(`${locale}:${base} got ${JSON.stringify(one)} want ${JSON.stringify(expected)}`);
      for(const stem of pluralStems){
        if(one==='1 '+stem||one.startsWith('1 '+stem+' ')||one.startsWith('1 '+stem+' ·')){
          bad.push(`${locale}:${base} => ${JSON.stringify(one)} (1 <plural>)`);
        }
      }
      // other-form with n=1 must differ from one-form when stems differ
      const otherAsOne=translate(locale,base+'_other',{n:1});
      if(otherAsOne!==expected&&one===otherAsOne){
        bad.push(`${locale}:${base} plural helper returned other-form for n=1`);
      }
    }
  }
  assert.equal(bad.length,0,bad.slice(0,30).join('\n'));
});

test('parseLocaleNumber B6 rules for pt-BR/es/en',()=>{
  // ASCII decimal without thousands (must NOT strip the dot in pt-BR/es)
  assert.equal(parseLocaleNumber('1234.56','pt-BR'),1234.56);
  assert.equal(parseLocaleNumber('1234.56','es'),1234.56);
  assert.equal(parseLocaleNumber('7.5','pt-BR'),7.5);
  assert.equal(parseLocaleNumber('7.5','es'),7.5);
  assert.equal(parseLocaleNumber('1234.56','en'),1234.56);
  assert.equal(parseLocaleNumber('7.5','en'),7.5);
  // Localized decimals
  assert.equal(parseLocaleNumber('7,5','pt-BR'),7.5);
  assert.equal(parseLocaleNumber('7,5','es'),7.5);
  assert.equal(parseLocaleNumber('1.234,56','pt-BR'),1234.56);
  assert.equal(parseLocaleNumber('1.234,56','es'),1234.56);
  assert.equal(parseLocaleNumber('1,234.56','en'),1234.56);
  // Ambiguous / invalid → null (never silent wrong value)
  assert.equal(parseLocaleNumber('1.234','pt-BR'),null);
  assert.equal(parseLocaleNumber('1.234','es'),null);
  assert.equal(parseLocaleNumber('abc','pt-BR'),null);
  assert.equal(parseLocaleNumber('7,5,5','pt-BR'),null);
  assert.equal(parseLocaleNumber('7,5','en'),null);
  assert.equal(parseLocaleNumber(''),null);
  assert.equal(parseLocaleNumber('   '),null);
  assert.equal(parseLocaleNumber(Number.NaN,'en'),null);
  // Negatives + plain numbers
  assert.equal(parseLocaleNumber('-7,5','pt-BR'),-7.5);
  assert.equal(parseLocaleNumber('-7.5','en'),-7.5);
  assert.equal(parseLocaleNumber(12,'pt-BR'),12);
});

test('pt-BR/es catalog values must not copy English (allowlist for CAD terms)',()=>{
  const en=catalogsByLocale.en;
  const offenders:string[]=[];
  for(const locale of ['pt-BR','es'] as const){
    const cat=catalogsByLocale[locale];
    for(const [key,enVal] of Object.entries(en)){
      const val=cat[key];
      if(typeof enVal!=='string'||typeof val!=='string')continue;
      if(val!==enVal)continue;
      const trimmed=enVal.trim();
      if(IDENTICAL_VALUE_ALLOWLIST.has(trimmed))continue;
      if(trimmed.length<=2)continue;
      if(/^[\d\s.,$%°\-_/]+$/.test(trimmed))continue;
      if(/\{[a-z]+\}/i.test(trimmed)&&trimmed.replace(/\{[a-z]+\}/gi,'').trim().length<=2)continue;
      offenders.push(`${locale}:${key}=${JSON.stringify(enVal)}`);
    }
  }
  assert.equal(offenders.length,0,offenders.slice(0,20).join('\n'));
});

test('error codes resolve to translated messages; unknown falls back via key miss',()=>{
  assert.match(translate('pt-BR',errorMessageKey('DAILY_LOG_DUPLICATE')),/diário/i);
  assert.match(translate('es',errorMessageKey('NOT_FOUND')),/no encontrado|Registro/i);
  assert.match(translate('pt-BR',errorMessageKey('FORBIDDEN')),/permissão/i);
  assert.match(translate('pt-BR',errorMessageKey('VALIDATION_ERROR')),/inválidos/i);
  assert.equal(translate('pt-BR',errorMessageKey('TOTALLY_UNKNOWN_CODE')),'errors.TOTALLY_UNKNOWN_CODE');
});
