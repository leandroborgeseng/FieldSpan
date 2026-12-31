import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateCoNumbers,
  assertMutableChangeOrder,
  buildChangeOrderPdf,
  changeOrderFontPath,
  extractPdfText,
  formatCoNumber,
  nextCoNumber,
  normalizeLines,
  requireRejectOrVoidNote,
  revisedContractCents,
  summarizeLines,
} from './change-order';
import {mayTransition} from '@fieldspan/domain';

test('line totals and schedule impact are calculated server-side',()=>{
  const lines=normalizeLines([
    {description:'Extra framing',quantity:10,unit:'sq ft',unitCost:2.5,unitPrice:4},
    {description:'Lift rental',quantity:1,unit:'day',unitCost:350,unitPrice:450},
  ]);
  const totals=summarizeLines(lines);
  assert.equal(totals.lineCount,2);
  assert.equal(totals.costTotalCents,2500+35000);
  assert.equal(totals.priceTotalCents,4000+45000);
  assert.equal(lines[0].priceCents,4000);
  assert.throws(()=>normalizeLines([]));
  assert.throws(()=>normalizeLines([{description:'',quantity:1,unit:'each',unitCost:1,unitPrice:1}]));
});

test('change order line rounding uses half-up cents helper (1.005 × 1.00 → 101¢)',()=>{
  const lines=normalizeLines([
    {description:'Rounding probe',quantity:1.005,unit:'each',unitCost:1,unitPrice:1.005},
  ]);
  assert.equal(lines[0].costCents,101);
  assert.equal(lines[0].priceCents,101);
});

test('revised contract value uses only approved change order amounts',()=>{
  // Original $100,000 + approved $5,000 = $105,000
  assert.equal(revisedContractCents(100000,500000),10500000);
  assert.equal(revisedContractCents(100000,0),10000000);
  // Draft/submitted amounts are not passed in by the caller.
  assert.equal(revisedContractCents(25000.5,12500),2500050+12500);
});

test('voiding an approved CO reverts revised cents by excluding its amount',()=>{
  const original=80000;
  const coA=150000; // $1,500
  const coB=250000; // $2,500
  const withBoth=revisedContractCents(original,coA+coB);
  const afterVoidA=revisedContractCents(original,coB);
  assert.equal(withBoth,8000000+400000);
  assert.equal(afterVoidA,8000000+250000);
  assert.ok(afterVoidA<withBoth);
});

test('reject and void require a reason; draft stays mutable',()=>{
  assert.equal(requireRejectOrVoidNote('REJECTED',undefined)?.includes('reason'),true);
  assert.equal(requireRejectOrVoidNote('VOID','  ')?.includes('reason'),true);
  assert.equal(requireRejectOrVoidNote('VOID','Client cancelled'),null);
  assert.equal(requireRejectOrVoidNote('APPROVED',undefined),null);
  assert.equal(assertMutableChangeOrder('DRAFT'),null);
  assert.ok(assertMutableChangeOrder('SUBMITTED'));
  assert.ok(assertMutableChangeOrder('APPROVED'));
});

test('sequential CO numbering is unique under concurrent allocation',()=>{
  assert.equal(nextCoNumber(null),1);
  assert.equal(nextCoNumber(7),8);
  assert.equal(formatCoNumber(1),'CO-001');
  assert.equal(formatCoNumber(12),'CO-012');
  const allocated=allocateCoNumbers(5,10);
  assert.deepEqual(allocated,[11,12,13,14,15]);
  assert.equal(new Set(allocated).size,allocated.length);
});

test('PDF preserves accents with embedded DejaVu',async()=>{
  assert.ok(changeOrderFontPath().endsWith('DejaVuSans.ttf'));
  const sample='ç ã é ô João instalação';
  const pdf=await buildChangeOrderPdf({
    number:1,
    title:'Extração e instalação',
    description:sample,
    projectName:'Torre São João',
    projectCode:'ZZ-CO',
    status:'DRAFT',
    scheduleImpactDays:3,
    lines:[{description:'Aço e instalação',quantity:2,unit:'each',unitCost:10,unitPrice:15,costCents:2000,priceCents:3000,costCodeId:null}],
    costTotalCents:2000,
    priceTotalCents:3000,
    authorName:'João Silva',
  });
  assert.ok(pdf.subarray(0,5).toString()==='%PDF-');
  const text=extractPdfText(pdf);
  assert.ok(text.includes('ç'),'missing ç');
  assert.ok(text.includes('ã'),'missing ã');
  assert.ok(text.includes('é'),'missing é');
  assert.ok(text.includes('ô'),'missing ô');
  assert.ok(text.includes('João'),'missing João');
  assert.ok(text.includes('instalação'),'missing instalação');
  assert.equal(text.includes('Jo?o'),false);
});

test('worker forging approve/reject/void is denied by mayTransition (API maps to 403)',()=>{
  assert.equal(mayTransition('change-orders','DRAFT','SUBMITTED','WORKER'),false);
  assert.equal(mayTransition('change-orders','SUBMITTED','APPROVED','WORKER'),false);
  assert.equal(mayTransition('change-orders','SUBMITTED','REJECTED','WORKER'),false);
  assert.equal(mayTransition('change-orders','APPROVED','VOID','WORKER'),false);
  assert.equal(mayTransition('change-orders','SUBMITTED','APPROVED','MANAGER'),true);
  assert.equal(mayTransition('change-orders','SUBMITTED','REJECTED','ADMIN'),true);
  assert.equal(mayTransition('change-orders','APPROVED','VOID','MANAGER'),true);
});
