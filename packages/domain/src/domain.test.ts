import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateCents,mayTransition,validateFields,human,resources} from './index';
test('human preserves JHA and Québec spelling',()=>{
 assert.equal(human('JHA'),'JHA');
 assert.equal(human('daily jha register'),'Daily JHA Register');
 assert.equal(human('Québec'),'Québec');
});
test('hourly and piecework round to CAD cents',()=>{
 assert.equal(calculateCents(8,35),28000);
 assert.equal(calculateCents(1836,0.344),63158);
 assert.equal(calculateCents(7.5,35),26250);
 assert.equal(calculateCents(1.005,1),101);
 assert.equal(calculateCents('1.005','1.00'),101);
});
test('cost codes resource exists for job costing budget CRUD',()=>{
 assert.ok(resources['cost-codes']);
 assert.ok(resources['cost-codes'].fields.some(f=>f.key==='budgetedAmount'));
 assert.ok(resources['cost-codes'].columns.includes('budgetedCents'));
 assert.ok(resources.timesheets.fields.some(f=>f.key==='costCodeId'));
 assert.ok(resources['purchase-orders'].fields.some(f=>f.key==='costCodeId'));
});
test('workers cannot self approve, and approved records cannot be reopened',()=>{
 assert.equal(mayTransition('timesheets','SUBMITTED','APPROVED','WORKER'),false);
 assert.equal(mayTransition('timesheets','DRAFT','SUBMITTED','WORKER'),true);
 assert.equal(mayTransition('timesheets','APPROVED','DRAFT','ADMIN'),false);
});
test('daily log workflow: workers submit; managers close and reopen',()=>{
 assert.equal(mayTransition('daily-logs','DRAFT','SUBMITTED','WORKER'),true);
 assert.equal(mayTransition('daily-logs','SUBMITTED','APPROVED','WORKER'),false);
 assert.equal(mayTransition('daily-logs','APPROVED','CLOSED','MANAGER'),true);
 assert.equal(mayTransition('daily-logs','CLOSED','DRAFT','ADMIN'),true);
 assert.equal(mayTransition('daily-logs','CLOSED','DRAFT','WORKER'),false);
});
test('daily log uniqueness fields validate project date and weather',()=>{
 const row=validateFields('daily-logs',{
  projectId:'proj_zzteste',
  workDate:'2026-12-31',
  weatherSource:'MANUAL',
  weatherSummary:'Clear',
  weatherTempC:-2,
  occurrenceCategory:'NONE',
  occurrenceImpact:'NONE',
  activities:'Framing',
 });
 assert.equal(row.workDate,'2026-12-31');
 assert.equal(row.weatherSource,'MANUAL');
 assert.throws(()=>validateFields('daily-logs',{workDate:'2026-02-31'},true));
});
test('daily log list columns include author for desktop DataTable',()=>{
 assert.ok(resources['daily-logs'].columns.includes('authorName'));
 assert.ok(resources['daily-logs'].columns.includes('workDate'));
 assert.equal(resources['daily-logs'].fields.some(f=>f.key==='authorName'),false);
});
test('change order workflow: managers approve/reject/void; workers denied',()=>{
 assert.equal(mayTransition('change-orders','DRAFT','SUBMITTED','MANAGER'),true);
 assert.equal(mayTransition('change-orders','SUBMITTED','APPROVED','MANAGER'),true);
 assert.equal(mayTransition('change-orders','SUBMITTED','REJECTED','MANAGER'),true);
 assert.equal(mayTransition('change-orders','APPROVED','VOID','ADMIN'),true);
 assert.equal(mayTransition('change-orders','SUBMITTED','APPROVED','WORKER'),false);
 assert.ok(resources['change-orders'].columns.includes('coNumber'));
 assert.ok(resources['change-orders'].columns.includes('authorName'));
 assert.ok(resources['change-orders'].statuses?.includes('VOID'));
});
test('reject overposting, impossible dates and invalid quantities',()=>{
 assert.throws(()=>validateFields('timesheets',{orgId:'other'},true));
 assert.throws(()=>validateFields('timesheets',{workDate:'2026-02-31'},true));
 assert.throws(()=>validateFields('timesheets',{hours:25},true));
});
