import {test} from 'node:test';
import assert from 'node:assert/strict';
import {approvalTabs,formatPoNumber,nextDecisionNote,requireReturnNote,summarizeBatch} from './workflow';

test('return without note is rejected',()=>{
  assert.equal(requireReturnNote('RETURNED',undefined),'Provide a reason for returning this record.');
  assert.equal(requireReturnNote('RETURNED','  '),'Provide a reason for returning this record.');
  assert.equal(requireReturnNote('RETURNED','Missing hours'),null);
  assert.equal(requireReturnNote('APPROVED',undefined),null);
});

test('approving without a new note preserves the prior return reason',()=>{
  assert.equal(nextDecisionNote('Fix quantity','','APPROVED'),'Fix quantity');
  assert.equal(nextDecisionNote('Fix quantity',undefined,'APPROVED'),'Fix quantity');
  assert.equal(nextDecisionNote('Fix quantity','Looks good now','APPROVED'),'Looks good now');
  assert.equal(nextDecisionNote(null,'Needs detail','RETURNED'),'Needs detail');
});

test('batch summary counts successes and failures',()=>{
  const summary=summarizeBatch([
    {id:'a',ok:true,to:'APPROVED'},
    {id:'b',ok:false,error:'Conflict'},
    {id:'c',ok:true,to:'APPROVED'},
  ]);
  assert.equal(summary.total,3);
  assert.equal(summary.ok,2);
  assert.equal(summary.failed,1);
});

test('unified approval tabs expose timesheets, POs, JHAs, daily logs and change orders with counters',()=>{
  const tabs=approvalTabs({timesheets:4,purchaseOrders:2,safety:1,dailyLogs:3,changeOrders:5});
  assert.deepEqual(tabs.map(t=>t.key),['timesheets','purchase-orders','safety','daily-logs','change-orders']);
  assert.equal(tabs[0].count,4);
  assert.equal(tabs[1].count,2);
  assert.equal(tabs[2].count,1);
  assert.equal(tabs[3].count,3);
  assert.equal(tabs[4].count,5);
});

test('PO numbers format as readable codes',()=>{
  assert.equal(formatPoNumber(12,'cuidxxxx'),'PO-0012');
  assert.equal(formatPoNumber(null,'abc123xyz').startsWith('PO-'),true);
});
