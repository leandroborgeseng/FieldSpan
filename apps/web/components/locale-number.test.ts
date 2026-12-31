import assert from 'node:assert/strict';
import test from 'node:test';
import {parseLocaleNumber} from '@fieldspan/i18n';

/** Mirrors project/CO money field save path: parse then persist number. */
function saveMoneyField(raw:unknown,locale:'en'|'pt-BR'|'es'){
  if(raw===''||raw===null||raw===undefined)return {ok:false as const,reason:'required'};
  const n=parseLocaleNumber(raw,locale);
  if(n===null)return {ok:false as const,reason:'invalid'};
  return {ok:true as const,value:n};
}

test('pt-BR contract 1234.56 persists 1234.56 (not 123456)',()=>{
  const r=saveMoneyField('1234.56','pt-BR');
  assert.equal(r.ok,true);
  if(r.ok)assert.equal(r.value,1234.56);
});

test('pt-BR contract 1.234,56 persists 1234.56',()=>{
  const r=saveMoneyField('1.234,56','pt-BR');
  assert.equal(r.ok,true);
  if(r.ok)assert.equal(r.value,1234.56);
});

test('pt-BR ambiguous 1.234 is rejected',()=>{
  assert.deepEqual(saveMoneyField('1.234','pt-BR'),{ok:false,reason:'invalid'});
});

test('es hours 7.5 and 7,5 both persist 7.5',()=>{
  assert.equal(saveMoneyField('7.5','es').ok&&(saveMoneyField('7.5','es') as any).value,7.5);
  assert.equal(saveMoneyField('7,5','es').ok&&(saveMoneyField('7,5','es') as any).value,7.5);
});

test('en contract 1,234.56 persists 1234.56; comma decimal rejected',()=>{
  const r=saveMoneyField('1,234.56','en');
  assert.equal(r.ok,true);
  if(r.ok)assert.equal(r.value,1234.56);
  assert.equal(saveMoneyField('7,5','en').ok,false);
});
