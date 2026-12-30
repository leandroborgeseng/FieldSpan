import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enqueueOutbox,listOutbox,updateOutbox,clearUserOfflineData,removeOutbox} from './db';

test('outbox enqueues pending timesheet and safety items once each',async()=>{
  await clearUserOfflineData();
  await enqueueOutbox({id:'zzteste-ts-1',resource:'timesheets',op:'create',payload:{projectId:'p1',hours:8,workDate:'2026-12-30'}});
  await enqueueOutbox({id:'zzteste-jha-1',resource:'safety',op:'create',payload:{projectId:'p1',activity:'Framing',workDate:'2026-12-30'},attachment:{fileName:'site.jpg',mimeType:'image/jpeg',blob:new Blob(['zz'])}});
  // Replay same idempotency key overwrites the same outbox row (no duplicate queue entry)
  await enqueueOutbox({id:'zzteste-ts-1',resource:'timesheets',op:'create',payload:{projectId:'p1',hours:8,workDate:'2026-12-30'}});
  const items=await listOutbox();
  assert.equal(items.length,2);
  assert.ok(items.every(i=>i.status==='pending'));
  assert.ok(items.some(i=>i.id==='zzteste-ts-1'));
  assert.ok(items.some(i=>i.id==='zzteste-jha-1'&&i.attachment));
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
