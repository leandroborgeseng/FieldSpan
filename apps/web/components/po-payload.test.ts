import assert from 'node:assert/strict';
import test from 'node:test';
import {buildPurchaseOrderCreatePayload,parseReceivedQty} from './po-payload';

test('PO create always sends receivedQty:0 when empty',()=>{
  const data=buildPurchaseOrderCreatePayload({
    projectId:'p1',supplierId:'s1',materialId:'m1',requiredDate:'2026-12-31',
    quantity:'10',unitCost:'12.5',receivedQty:'',notes:'',
  },'en');
  assert.equal(data.receivedQty,0);
  assert.equal(data.quantity,10);
  assert.equal(data.unitCost,12.5);
});

test('PO create pt-BR parses 1.234,56 unit cost and keeps receivedQty 0',()=>{
  const data=buildPurchaseOrderCreatePayload({
    projectId:'p1',supplierId:'s1',materialId:'m1',requiredDate:'2026-12-31',
    quantity:'100',unitCost:'1.234,56',
  },'pt-BR',{invalidNumber:'Informe um número válido.'});
  assert.equal(data.receivedQty,0);
  assert.equal(data.unitCost,1234.56);
});

test('PO receive rejects ambiguous 1.234 in pt-BR/es',()=>{
  assert.equal(parseReceivedQty('1.234','pt-BR'),null);
  assert.equal(parseReceivedQty('1.234','es'),null);
  assert.equal(parseReceivedQty('1.234,0','pt-BR'),1234);
  assert.equal(parseReceivedQty('7.5','pt-BR'),7.5);
  assert.equal(parseReceivedQty('7,5','pt-BR'),7.5);
});

test('PO create rejects ambiguous quantity 1.234 in pt-BR',()=>{
  assert.throws(()=>buildPurchaseOrderCreatePayload({
    projectId:'p1',supplierId:'s1',materialId:'m1',requiredDate:'2026-12-31',
    quantity:'1.234',unitCost:'10',
  },'pt-BR',{invalidNumber:'Informe um número válido.'}),/número válido/);
});
