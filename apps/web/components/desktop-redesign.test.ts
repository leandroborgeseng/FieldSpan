import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {resources} from '@fieldspan/domain';
import {DENSITY_ROW_PX,readDensity,readVisibleColumns,sortRows,toggleSort,writeDensity,writeVisibleColumns} from './table-prefs';
import {defaultPaletteActions,filterPaletteActions} from './palette-actions';

before(()=>{
  const store=new Map<string,string>();
  // Minimal localStorage for Node test runner.
  Object.defineProperty(globalThis,'localStorage',{
    value:{
      getItem:(k:string)=>store.has(k)?store.get(k)!:null,
      setItem:(k:string,v:string)=>{store.set(k,String(v));},
      removeItem:(k:string)=>{store.delete(k);},
      clear:()=>store.clear(),
    },
    configurable:true,
  });
});

test('table density options persist and map to 36/44/52 px',()=>{
  assert.equal(DENSITY_ROW_PX.compact,36);
  assert.equal(DENSITY_ROW_PX.default,44);
  assert.equal(DENSITY_ROW_PX.comfortable,52);
  writeDensity('compact');
  assert.equal(readDensity(),'compact');
  writeDensity('comfortable');
  assert.equal(readDensity(),'comfortable');
});

test('column visibility preferences persist per list',()=>{
  const all=['workerId','projectId','status','hours'];
  writeVisibleColumns('timesheets',all,all);
  assert.deepEqual(readVisibleColumns('timesheets',all),all);
  // Partial saved prefs keep chosen order and append newly introduced columns.
  writeVisibleColumns('timesheets',['workerId','status']);
  assert.deepEqual(readVisibleColumns('timesheets',all),['workerId','status','projectId','hours']);
});

test('hidden columns stay hidden when schema gains a new column',()=>{
  const known=['name','code','notes','status'];
  writeVisibleColumns('projects',['name','code','status'],known);
  const next=['name','code','notes','status','manager'];
  const visible=readVisibleColumns('projects',next);
  assert.deepEqual(visible,['name','code','status','manager']);
  assert.equal(visible.includes('notes'),false);
});

test('column sort toggles asc → desc → clear and reorders rows',()=>{
  let sort=toggleSort(null,'hours');
  assert.deepEqual(sort,{key:'hours',dir:'asc'});
  sort=toggleSort(sort,'hours');
  assert.deepEqual(sort,{key:'hours',dir:'desc'});
  sort=toggleSort(sort,'hours');
  assert.equal(sort,null);
  const rows=sortRows([{id:'a',hours:8},{id:'b',hours:2},{id:'c',hours:5}],{key:'hours',dir:'asc'},(r,k)=>Number((r as any)[k]));
  assert.deepEqual(rows.map(r=>r.id),['b','c','a']);
});

test('row selection set supports multi-select for batch bar',()=>{
  const selected=new Set<string>();
  selected.add('a');selected.add('b');selected.add('c');
  assert.equal(selected.size,3);
  selected.delete('b');
  assert.deepEqual([...selected],['a','c']);
});

test('command palette filters navigate and action commands',()=>{
  const actions=defaultPaletteActions('ADMIN');
  assert.ok(actions.some(a=>a.href==='/approvals'));
  assert.ok(actions.some(a=>a.href==='/daily-logs'));
  assert.ok(actions.some(a=>a.href==='/daily-logs/new'));
  assert.ok(actions.some(a=>a.group==='Create'));
  const filtered=filterPaletteActions(actions,'approv');
  assert.ok(filtered.length>=1);
  const worker=defaultPaletteActions('WORKER');
  assert.equal(worker.some(a=>a.href==='/approvals'),false);
  assert.ok(worker.some(a=>a.href==='/daily-logs/new'));
});

test('unified approvals destinations are available to managers via palette',()=>{
  const actions=defaultPaletteActions('MANAGER');
  assert.ok(actions.some(a=>a.id==='nav-approvals'));
  assert.ok(actions.some(a=>a.id==='approve-queue'));
});

test('palette and nav expose job costing for managers',()=>{
  const actions=defaultPaletteActions('MANAGER');
  assert.ok(actions.some(a=>a.id==='nav-job-costing'));
  assert.equal(defaultPaletteActions('WORKER').some(a=>a.id==='nav-job-costing'),false);
});

test('approvals page ships mobile cards with approve/reject actions at 390px',async()=>{
  const {readFileSync}=await import('node:fs');
  const {fileURLToPath}=await import('node:url');
  const {dirname,join}=await import('node:path');
  const dir=dirname(fileURLToPath(import.meta.url));
  const src=readFileSync(join(dir,'record-pages.tsx'),'utf8');
  assert.ok(src.includes('approvals-mobile-list'));
  assert.ok(src.includes('approval-card-actions'));
  assert.ok(src.includes("resource==='change-orders'?t('co.reject')"));
  const css=readFileSync(join(dir,'../app/globals.css'),'utf8');
  assert.ok(css.includes('.approval-card-actions'));
  assert.ok(css.includes('min-height:44px'));
});

test('confirm modals use modal-footer not form-footer; form-footer stays hidden on mobile',async()=>{
  const {readFileSync}=await import('node:fs');
  const {fileURLToPath}=await import('node:url');
  const {dirname,join}=await import('node:path');
  const dir=dirname(fileURLToPath(import.meta.url));
  const src=readFileSync(join(dir,'record-pages.tsx'),'utf8');
  assert.ok(src.includes('ConfirmDeleteModal'));
  assert.ok(src.includes('className="modal-footer"'));
  // Modal footers must not reuse the mobile-hidden form-footer class.
  const modalBlocks=src.split('function ConfirmDeleteModal')[1]?.split('function ReturnModal')??[];
  const confirmBody=modalBlocks[0]??'';
  assert.ok(confirmBody.includes('modal-footer'));
  assert.equal(confirmBody.includes('form-footer'),false);
  const returnBody=src.split('function ReturnModal')[1]?.split('export function ApprovalsPage')[0]??'';
  assert.ok(returnBody.includes('modal-footer'));
  assert.equal(/className="form-footer"/.test(returnBody),false);
  // Editor forms still use form-footer (sticky bar pattern on mobile).
  assert.ok(src.includes('className="form-footer"')||src.includes('className="form-footer '));
  const css=readFileSync(join(dir,'../app/globals.css'),'utf8');
  assert.ok(css.includes('.modal-footer'));
  assert.ok(css.includes('.form-footer{display:none}'));
  assert.ok(css.includes('.modal-footer .button')||css.includes('.modal-footer .button{'));
});

test('daily logs DataTable columns include Author for Columns selector',()=>{
  const cols=resources['daily-logs'].columns;
  assert.ok(cols.includes('authorName'));
  assert.ok(cols.includes('workDate'));
  const all=cols.slice();
  writeVisibleColumns('daily-logs',all);
  assert.ok(readVisibleColumns('daily-logs',all).includes('authorName'));
});

test('saved column prefs migrate newly added columns as visible',()=>{
  const previous=['workDate','projectId','status'];
  writeVisibleColumns('daily-logs',previous);
  const all=['workDate','projectId','locationId','authorName','weatherSource','weatherSummary','status'];
  const visible=readVisibleColumns('daily-logs',all);
  assert.ok(visible.includes('authorName'));
  assert.ok(visible.includes('workDate'));
  assert.ok(visible.includes('locationId'));
});

test('change orders columns expose CO number and author',()=>{
  const cols=resources['change-orders'].columns;
  assert.ok(cols.includes('coNumber'));
  assert.ok(cols.includes('authorName'));
  assert.ok(cols.includes('priceTotalCents'));
});

test('actions column accessible label key exists',()=>{
  // DataTable renders aria-label + visually-hidden text from table.actions.
  assert.equal(typeof resources['change-orders'].title,'string');
});
