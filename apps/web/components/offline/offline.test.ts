import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enqueueOutbox,listOutbox,updateOutbox,clearUserOfflineData,removeOutbox} from './db';
import {buildTimesheetCreatePayload} from '../timesheet-payload';

test('outbox enqueues pending timesheet and safety items once each',async()=>{
  await clearUserOfflineData();
  const hourly=buildTimesheetCreatePayload({projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:8,rate:35});
  assert.equal(hourly.quantity,0);
  await enqueueOutbox({id:'zzteste-ts-1',resource:'timesheets',op:'create',payload:hourly});
  await enqueueOutbox({id:'zzteste-jha-1',resource:'safety',op:'create',payload:{projectId:'p1',activity:'Framing',workDate:'2026-12-30'},attachment:{fileName:'site.jpg',mimeType:'image/jpeg',blob:new Blob(['zz'])}});
  await enqueueOutbox({id:'zzteste-dl-1',resource:'daily-logs',op:'create',payload:{projectId:'p1',workDate:'2026-12-30',weatherSource:'MANUAL',activities:'Framing',occurrenceCategory:'NONE',occurrenceImpact:'NONE'},attachment:{fileName:'log.jpg',mimeType:'image/jpeg',blob:new Blob(['dl'])}});
  // Replay same idempotency key overwrites the same outbox row (no duplicate queue entry)
  await enqueueOutbox({id:'zzteste-ts-1',resource:'timesheets',op:'create',payload:hourly});
  const items=await listOutbox();
  assert.equal(items.length,3);
  assert.ok(items.every(i=>i.status==='pending'));
  assert.ok(items.some(i=>i.id==='zzteste-ts-1'&&(i.payload as {quantity:number}).quantity===0));
  assert.ok(items.some(i=>i.id==='zzteste-jha-1'&&i.attachment));
  assert.ok(items.some(i=>i.id==='zzteste-dl-1'&&i.resource==='daily-logs'&&i.attachment));
  await clearUserOfflineData();
});

test('failed outbox item can be retried as pending',async()=>{
  await clearUserOfflineData();
  const payload=buildTimesheetCreatePayload({projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:7,rate:30});
  await enqueueOutbox({id:'zzteste-retry',resource:'timesheets',op:'create',payload});
  await updateOutbox('zzteste-retry',{status:'failed',lastError:'quantity: Required'});
  let item=(await listOutbox()).find(i=>i.id==='zzteste-retry');
  assert.equal(item?.status,'failed');
  await updateOutbox('zzteste-retry',{status:'pending',lastError:undefined});
  item=(await listOutbox()).find(i=>i.id==='zzteste-retry');
  assert.equal(item?.status,'pending');
  assert.equal((item?.payload as {quantity:number}).quantity,0);
  assert.equal((item?.payload as {hours:number}).hours,7);
  await clearUserOfflineData();
});

test('conflict marks needs attention without silent overwrite',async()=>{
  await clearUserOfflineData();
  await enqueueOutbox({id:'zzteste-conflict',resource:'timesheets',op:'update',payload:{hours:9},baseVersion:1,serverId:'rec1'});
  await updateOutbox('zzteste-conflict',{status:'conflict',conflictServer:{id:'rec1',hours:7,version:2},lastError:'Version conflict'});
  const items=await listOutbox();
  const item=items.find(i=>i.id==='zzteste-conflict');
  assert.ok(item);
  assert.equal(item!.status,'conflict');
  assert.equal((item!.conflictServer as {version:number}).version,2);
  assert.notEqual((item!.payload as {hours:number}).hours,(item!.conflictServer as {hours:number}).hours);
  await removeOutbox('zzteste-conflict');
  await clearUserOfflineData();
});

test('logout cleanup deletes indexeddb stores',async()=>{
  await clearUserOfflineData();
  await enqueueOutbox({id:'zzteste-logout',resource:'timesheets',op:'create',payload:{hours:1}});
  assert.ok((await listOutbox()).length>=1);
  await clearUserOfflineData();
  assert.equal((await listOutbox()).length,0);
});
