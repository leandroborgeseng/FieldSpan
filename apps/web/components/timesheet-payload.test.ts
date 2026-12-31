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

test('pt-BR comma decimal hours parse without NaN',()=>{
  const data=buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:'7,5',rate:'35,5',
  },false,'pt-BR');
  assert.equal(data.hours,7.5);
  assert.equal(data.rate,35.5);
});

test('pt-BR ASCII decimal hours 7.5 and 1234.56 stay correct (no silent *10)',()=>{
  const a=buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:'7.5',rate:'35',
  },false,'pt-BR');
  assert.equal(a.hours,7.5);
  const b=buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:'8',rate:'1234.56',
  },false,'pt-BR');
  assert.equal(b.rate,1234.56);
});

test('pt-BR ambiguous 1.234 hours are rejected',()=>{
  assert.throws(()=>buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:'1.234',rate:10,
  },false,'pt-BR',{
    projectRequired:'Projeto é obrigatório.',
    workerRequired:'Trabalhador é obrigatório.',
    workDateRequired:'Data do trabalho é obrigatória.',
    hoursRequired:'Horas trabalhadas são obrigatórias.',
    rateRequired:'Taxa horária é obrigatória.',
    quantityRequired:'Quantidade de empreitada é obrigatória.',
    rateIdRequired:'Código de ofício / taxa é obrigatório.',
    invalidNumber:'Informe um número válido.',
  }),/número válido/);
});

test('invalid hours throw translated-style error message',()=>{
  assert.throws(()=>buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:'abc',rate:10,
  },false,'pt-BR',{
    projectRequired:'Projeto é obrigatório.',
    workerRequired:'Trabalhador é obrigatório.',
    workDateRequired:'Data do trabalho é obrigatória.',
    hoursRequired:'Horas trabalhadas são obrigatórias.',
    rateRequired:'Taxa horária é obrigatória.',
    quantityRequired:'Quantidade de empreitada é obrigatória.',
    rateIdRequired:'Código de ofício / taxa é obrigatório.',
    invalidNumber:'Informe um número válido.',
  }),/número válido/);
});

test('negative hours (-5) throw hoursPositive message without crashing',()=>{
  assert.throws(()=>buildTimesheetCreatePayload({
    projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',hours:'-5',rate:38,
  },false,'pt-BR',{
    projectRequired:'Projeto é obrigatório.',
    workerRequired:'Trabalhador é obrigatório.',
    workDateRequired:'Data do trabalho é obrigatória.',
    hoursRequired:'Horas trabalhadas são obrigatórias.',
    rateRequired:'Taxa horária é obrigatória.',
    quantityRequired:'Quantidade de empreitada é obrigatória.',
    rateIdRequired:'Código de ofício / taxa é obrigatório.',
    invalidNumber:'Informe um número válido.',
    hoursPositive:'As horas devem ser maiores que zero.',
  }),/maiores que zero/);
});
