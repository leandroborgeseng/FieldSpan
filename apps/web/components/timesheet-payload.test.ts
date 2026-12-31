import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildTimesheetCreatePayload} from './timesheet-payload';

test('hourly timesheet payload always includes quantity:0',()=>{
  const data=buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:7,rate:35,notes:'',
  });
  assert.equal(data.payMode,'HOURLY');
  assert.equal(data.hours,7);
  assert.equal(data.quantity,0);
  assert.equal(data.rateId,null);
  assert.equal(data.rate,35);
});

test('piecework timesheet payload always includes hours:0',()=>{
  const data=buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'PIECEWORK',quantity:100,rateId:'r1',notes:'',
  });
  assert.equal(data.payMode,'PIECEWORK');
  assert.equal(data.hours,0);
  assert.equal(data.quantity,100);
  assert.equal(data.rateId,'r1');
  assert.equal(data.rate,0);
});

test('worker hourly locks rate to 0 for server-derived rate',()=>{
  const data=buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:8,rate:99,
  },true);
  assert.equal(data.rate,0);
  assert.equal(data.quantity,0);
});
