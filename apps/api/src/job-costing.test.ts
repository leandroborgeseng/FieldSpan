import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateCents,decimalToScaledInt,divHalfUp,dollarsToCents} from '@fieldspan/domain';
import {
  alertFor,
  buildJobCostPanel,
  calendarDaysInclusive,
  committedPoCents,
  consumedPercent,
  jobCostPanelToCsv,
  projectBurnProjection,
  receivedPoCents,
  subDecimals,
} from './job-costing';

test('half-up cents helper avoids float drift (1.005 × 1.00 → 101¢)',()=>{
  assert.equal(calculateCents(1.005,1),101);
  assert.equal(calculateCents('1.005','1.00'),101);
  assert.equal(calculateCents(8,35),28000);
  assert.equal(calculateCents(1836,0.344),63158);
  assert.equal(calculateCents(7.5,35),26250);
  assert.equal(dollarsToCents(100000.005),10000001);
  assert.equal(dollarsToCents('1.005'),101);
  assert.equal(Number(divHalfUp(5n,2n)),3);
  assert.equal(Number(decimalToScaledInt(1.005,2)),101);
});

test('actual labour uses Hourly hours×rate and Piecework qty×rate via calculateCents',()=>{
  const hourly=calculateCents(8,42.5); // 34000
  const piece=calculateCents(1200,0.344); // 41280
  assert.equal(hourly,34000);
  assert.equal(piece,41280);
});

test('committed PO is unreceived qty × unit cost; received is actual',()=>{
  assert.equal(committedPoCents(100,40,19.5),calculateCents(60,19.5));
  assert.equal(committedPoCents(10,10,5),0);
  assert.equal(receivedPoCents(40,19.5),calculateCents(40,19.5));
  assert.equal(subDecimals(100,40),'60');
});

test('revised budget adds approved CO cost impact; alert and projection',()=>{
  const panel=buildJobCostPanel({
    projectId:'p1',projectName:'ZZTESTE Tower',projectCode:'ZZ-JC',
    startDate:'2026-01-01',endDate:'2026-01-31',asOfDate:'2026-01-11',
    rows:[
      {costCodeId:'c1',code:'L-01',description:'Labour',category:'LABOUR',budgetedCents:100000,coImpactCents:20000,actualCents:50000,committedCents:40000},
      {costCodeId:'c2',code:'M-01',description:'Material',category:'MATERIAL',budgetedCents:50000,coImpactCents:0,actualCents:45000,committedCents:10000},
    ],
  });
  assert.equal(panel.hasBudget,true);
  assert.equal(panel.rows[0].revisedCents,120000);
  assert.equal(panel.rows[0].remainingCents,120000-50000-40000);
  assert.equal(panel.rows[0].alert,'OK'); // 90000/120000 = 75%
  assert.equal(panel.rows[1].alert,'OVER'); // 55000 > 50000 revised
  assert.equal(alertFor(50000,40000,120000),'OK');
  assert.equal(alertFor(100000,30000,120000),'OVER');
  assert.equal(alertFor(100000,8000,120000),'WARN'); // 108000/120000=90%
  assert.equal(consumedPercent(108000,0,120000),90);
  assert.equal(calendarDaysInclusive('2026-01-01','2026-01-11'),11);
  assert.equal(calendarDaysInclusive('2026-01-01','2026-01-31'),31);
  // 11 elapsed of 31 → projected = halfUp(50000*31/11)
  assert.equal(projectBurnProjection(50000,'2026-01-01','2026-01-31','2026-01-11'),Number(divHalfUp(50000n*31n,11n)));
  assert.equal(projectBurnProjection(50000,'2026-01-01','2026-01-31','2026-02-01'),50000);
  assert.ok(panel.projectionMethod.includes('Linear burn'));
  assert.ok(panel.roundingRule.includes('half-up'));
});

test('CSV export includes header and totals row',()=>{
  const panel=buildJobCostPanel({
    projectId:'p1',projectName:'ZZ',projectCode:'ZZ',
    startDate:'2026-01-01',endDate:'2026-02-01',asOfDate:'2026-01-15',
    rows:[{costCodeId:'c1',code:'L-01',description:'Labour',category:'LABOUR',budgetedCents:1000,coImpactCents:0,actualCents:200,committedCents:100}],
  });
  const csv=jobCostPanelToCsv(panel);
  assert.ok(csv.includes('Cost code'));
  assert.ok(csv.includes('L-01'));
  assert.ok(csv.includes('TOTAL'));
  assert.ok(csv.startsWith('\uFEFF'));
});

test('panel without budget flags hasBudget false and avoids misleading variance pressure',()=>{
  const panel=buildJobCostPanel({
    projectId:'p1',projectName:'ZZ',projectCode:'ZZ',
    startDate:'2026-01-01',endDate:'2026-02-01',asOfDate:'2026-01-15',
    rows:[{costCodeId:null,code:'UNALLOCATED',description:'x',category:'UNALLOCATED',budgetedCents:0,coImpactCents:0,actualCents:500,committedCents:0}],
  });
  assert.equal(panel.hasBudget,false);
  assert.equal(panel.totals.consumedPct,null);
});
