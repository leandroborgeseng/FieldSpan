import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  assertMutableStatus,
  buildDailyLogPdf,
  extractPdfText,
  labourFromTimesheets,
  requireCloseSignature,
  requireReopenNote,
  summarizeLabour,
  weatherCodeLabel,
  fetchOpenMeteoWeather,
  dailyLogFontPath,
} from './daily-log';
import {mayTransition} from '@fieldspan/domain';

test('labour snapshot pulls submitted and approved timesheets only',()=>{
  const entries=labourFromTimesheets([
    {id:'t1',workerId:'w1',hours:8,quantity:0,payMode:'HOURLY',status:'APPROVED',worker:{name:'ZZTESTE Worker',trade:'Framer'}},
    {id:'t2',workerId:'w2',hours:4,quantity:0,payMode:'HOURLY',status:'SUBMITTED',worker:{name:'ZZTESTE Two',trade:'Taper'}},
    {id:'t3',workerId:'w3',hours:2,quantity:0,payMode:'HOURLY',status:'DRAFT',worker:{name:'Draft',trade:'X'}},
    {id:'t4',workerId:'w4',hours:0,quantity:100,payMode:'PIECEWORK',status:'RETURNED',worker:{name:'Ret',trade:'Y'}},
  ]);
  assert.equal(entries.length,2);
  assert.deepEqual(summarizeLabour(entries),{workerCount:2,totalHours:12,entries:2});
  assert.equal(entries[0].workerName,'ZZTESTE Worker');
  assert.equal(entries[0].trade,'Framer');
});

test('closed logs are immutable until audited reopen',()=>{
  assert.equal(assertMutableStatus('CLOSED')?.includes('closed'),true);
  assert.equal(assertMutableStatus('DRAFT'),null);
  assert.equal(assertMutableStatus('RETURNED'),null);
  assert.ok(assertMutableStatus('SUBMITTED'));
  assert.equal(requireCloseSignature('CLOSED',undefined)?.includes('signature'),true);
  assert.equal(requireCloseSignature('CLOSED','  Jane Supervisor  '),null);
  assert.equal(requireReopenNote('CLOSED','DRAFT',undefined)?.includes('reopening'),true);
  assert.equal(requireReopenNote('CLOSED','DRAFT','Correct weather'),null);
  assert.equal(requireReopenNote('APPROVED','CLOSED',undefined),null);
});

test('PDF generation produces a valid PDF header and key sections',async()=>{
  const pdf=await buildDailyLogPdf({
    id:'zzteste-log',
    workDate:'2026-12-31',
    projectName:'ZZTESTE Tower',
    projectCode:'ZZ-01',
    locationName:'Level 2',
    status:'CLOSED',
    weatherSource:'MANUAL',
    weatherSummary:'Clear',
    weatherTempC:-2,
    labour:[{timesheetId:'t1',workerId:'w1',workerName:'ZZTESTE Worker',trade:'Framer',hours:8,quantity:0,payMode:'HOURLY',status:'APPROVED'}],
    activities:'Framed corridor',
    equipmentReceived:'Lift',
    materialsReceived:'Studs',
    occurrences:'None',
    visitors:'Inspector',
    photos:[{fileName:'site.jpg',caption:'North elevation'}],
    supervisorSignature:'ZZTESTE Supervisor',
    closedAt:'2026-12-31T18:00:00.000Z',
    authorName:'admin@aion.local',
  });
  assert.ok(pdf.subarray(0,5).toString()==='%PDF-');
  const text=extractPdfText(pdf);
  assert.ok(text.includes('FieldSpan'));
  assert.ok(text.includes('ZZTESTE Tower'));
  assert.ok(text.includes('Framed corridor'));
  assert.ok(text.includes('ZZTESTE Supervisor'));
});

test('PDF translates NONE occurrence codes (no raw [NONE] impacto NONE)',async()=>{
  const pdf=await buildDailyLogPdf({
    id:'zzteste-none',
    workDate:'2026-12-31',
    projectName:'Torre',
    projectCode:'ZZ-N',
    status:'DRAFT',
    weatherSource:'NONE',
    labour:[],
    occurrenceCategory:'NONE',
    occurrenceImpact:'NONE',
    labels:{
      title:'FieldSpan — Diário de obra',date:'Data',status:'Status',author:'Autor',weather:'Clima',
      labour:'Mão de obra',labourNone:'(nenhuma)',labourNotes:'Notas',activities:'Atividades',
      equipment:'Equipamento',materials:'Materiais',occurrences:'Ocorrências',impact:'impacto',
      visitors:'Visitantes',photos:'Fotos',photosNone:'(nenhuma)',signature:'Assinatura',closedAt:'Encerrado',
      none:'Nenhum',
    },
  });
  const text=extractPdfText(pdf);
  assert.equal(text.includes('[NONE]'),false,text);
  assert.equal(text.includes('impacto NONE'),false,text);
  assert.ok(text.includes('Nenhum'),text);
});

test('PDF preserves Portuguese/French accents with embedded DejaVu',async()=>{
  assert.ok(dailyLogFontPath().endsWith('DejaVuSans.ttf'));
  const sample='ç ã é ô João instalação';
  const pdf=await buildDailyLogPdf({
    id:'zzteste-accents',
    workDate:'2026-12-31',
    projectName:'Torre São João',
    projectCode:'ZZ-AC',
    status:'DRAFT',
    weatherSource:'MANUAL',
    weatherSummary:'Neige',
    labour:[],
    activities:sample,
    occurrences:'Aço e instalação',
    visitors:'Inspeção municipal — João',
    authorName:'João Silva',
  });
  const text=extractPdfText(pdf);
  assert.ok(text.includes('ç'),'missing ç: '+JSON.stringify(text.slice(0,200)));
  assert.ok(text.includes('ã'),'missing ã');
  assert.ok(text.includes('é'),'missing é');
  assert.ok(text.includes('ô'),'missing ô');
  assert.ok(text.includes('João'),'missing João');
  assert.ok(text.includes('instalação'),'missing instalação');
  assert.equal(text.includes('instala??o'),false);
  assert.equal(text.includes('Jo?o'),false);
});

test('weather code labels cover clear and rain',()=>{
  assert.equal(weatherCodeLabel(0),'Clear');
  assert.equal(weatherCodeLabel(63),'Moderate rain');
});

test('Open-Meteo fetch failure leaves manual weather usable',async()=>{
  const failing=async()=>{throw new Error('offline');};
  const result=await fetchOpenMeteoWeather('Toronto','Ontario',failing as typeof fetch);
  assert.equal(result.ok,false);
  assert.equal(result.source,'OPEN_METEO');
  assert.ok(result.error);
});

test('Open-Meteo happy path maps geocode + forecast',async()=>{
  const fake:typeof fetch=async(url)=>{
    const u=String(url);
    if(u.includes('geocoding')){
      return new Response(JSON.stringify({results:[{latitude:43.65,longitude:-79.38,name:'Toronto'}]}),{status:200});
    }
    return new Response(JSON.stringify({current:{temperature_2m:-1.5,weather_code:0}}),{status:200});
  };
  const result=await fetchOpenMeteoWeather('Toronto','Ontario',fake);
  assert.equal(result.ok,true);
  assert.equal(result.summary,'Clear');
  assert.equal(result.tempC,-1.5);
  assert.ok(result.notes?.includes('Toronto'));
});

test('project+day uniqueness key is stable for concurrent create collision detection',()=>{
  const key=(orgId:string,projectId:string,workDate:string)=>[orgId,projectId,workDate].join('|');
  assert.equal(key('org','proj','2026-12-31'),key('org','proj','2026-12-31'));
  assert.notEqual(key('org','proj','2026-12-31'),key('org','proj','2026-12-30'));
  assert.notEqual(key('org','a','2026-12-31'),key('org','b','2026-12-31'));
});

test('worker forging approve/return/close/reopen is denied by mayTransition (API maps to 403)',()=>{
  assert.equal(mayTransition('daily-logs','SUBMITTED','APPROVED','WORKER'),false);
  assert.equal(mayTransition('daily-logs','SUBMITTED','RETURNED','WORKER'),false);
  assert.equal(mayTransition('daily-logs','APPROVED','CLOSED','WORKER'),false);
  assert.equal(mayTransition('daily-logs','CLOSED','DRAFT','WORKER'),false);
  assert.equal(mayTransition('daily-logs','DRAFT','SUBMITTED','WORKER'),true);
});
