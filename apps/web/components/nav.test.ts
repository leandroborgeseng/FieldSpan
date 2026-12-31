import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bottomNavFor,moreItemsFor,pageTitleKey} from './nav';

test('worker bottom nav has Today Time Tasks Safety More',()=>{
  const items=bottomNavFor('WORKER');
  assert.equal(items.length,5);
  assert.deepEqual(items.map(i=>i.key),['today','time','tasks','safety','more']);
  assert.equal(items[4].path,'/more');
});

test('manager and admin bottom nav share Overview Site Approvals Projects More',()=>{
  for(const role of ['MANAGER','ADMIN'] as const){
    const items=bottomNavFor(role);
    assert.equal(items.length,5);
    assert.deepEqual(items.map(i=>i.key),['overview','site','approvals','projects','more']);
  }
});

test('more sheet maps modules by role without exceeding office/field/account groups',()=>{
  const worker=moreItemsFor('WORKER');
  assert.ok(worker.some(i=>i.path==='/documents'));
  assert.ok(worker.some(i=>i.path==='/daily-logs'));
  assert.ok(!worker.some(i=>i.path==='/finance'));
  assert.ok(!worker.some(i=>i.path==='/workers'));
  const admin=moreItemsFor('ADMIN');
  assert.ok(admin.some(i=>i.path==='/users'));
  assert.ok(admin.some(i=>i.path==='/finance'));
  assert.ok(admin.some(i=>i.path==='/daily-logs'));
  assert.ok(admin.some(i=>i.path==='/change-orders'));
  assert.ok(!worker.some(i=>i.path==='/change-orders'));
  assert.ok(admin.every(i=>['field','office','account'].includes(i.group)));
});

test('page titles resolve for primary modules',()=>{
  assert.equal(pageTitleKey('/'),'nav.overview');
  assert.equal(pageTitleKey('/site'),'nav.site');
  assert.equal(pageTitleKey('/safety/new'),'nav.safety');
  assert.equal(pageTitleKey('/daily-logs/new'),'nav.dailyLogs');
  assert.equal(pageTitleKey('/change-orders'),'nav.changeOrders');
  assert.equal(pageTitleKey('/more'),'nav.more');
});
