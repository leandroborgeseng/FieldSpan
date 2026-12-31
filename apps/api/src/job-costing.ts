/**
 * Job costing (N3): pure CAD-cent calculations for budget / revised / committed / actual.
 *
 * Projection method (documented): linear burn of cumulative *actual* cost from the
 * project startDate through the as-of date, extrapolated to endDate.
 *   projectedFinalCents = halfUp(actualCents * totalDays / elapsedDays)
 * when asOf is on/after start and before end; equals actual when the schedule is
 * complete or actual is zero. Uses calendar days (inclusive of start).
 * Rounding: half-up via @fieldspan/domain divHalfUp / calculateCents (no float).
 *
 * Alert thresholds (basis points, before display rounding):
 *   OVER when usedCents > revisedCents
 *   WARN when usedCents * 10000 >= revisedCents * 9000  (≥ 90.00%)
 *   OK otherwise
 *   NO_BUDGET when revisedCents <= 0 (no variance / overrun messaging)
 */

import {calculateCents,decimalToScaledInt,divHalfUp,dollarsToCents,type CostCategory} from '@fieldspan/domain';

export type JobCostAlert='OK'|'WARN'|'OVER'|'NO_BUDGET';

export type JobCostRowInput={
  costCodeId:string|null;
  code:string;
  description:string;
  category:CostCategory|'UNALLOCATED';
  budgetedCents:number;
  coImpactCents:number;
  actualCents:number;
  committedCents:number;
};

export type JobCostRow=JobCostRowInput&{
  revisedCents:number;
  remainingCents:number|null;
  consumedPct:number|null;
  consumedBp:number|null;
  alert:JobCostAlert;
  projectedFinalCents:number|null;
};

export type JobCostPanel={
  projectId:string;
  projectName:string;
  projectCode:string;
  hasBudget:boolean;
  startDate:string;
  endDate:string;
  asOfDate:string;
  projectionMethod:string;
  roundingRule:string;
  totals:JobCostRow;
  rows:JobCostRow[];
};

export const PROJECTION_METHOD=
  'Linear burn of cumulative actual CAD from project startDate to as-of, extrapolated to endDate: projectedFinalCents = halfUp(actualCents × totalCalendarDays ÷ elapsedCalendarDays). Equals actual when as-of ≥ endDate or actual is 0.';

export const ROUNDING_RULE='half-up (ties toward +∞ for positive amounts); BigInt fixed-point, no IEEE-754 intermediates';

/** WARN threshold in basis points (90.00% = 9000 bp). */
export const WARN_BP=9000;

export function calendarDaysInclusive(from:string,to:string):number{
  const a=Date.parse(from+'T00:00:00Z');
  const b=Date.parse(to+'T00:00:00Z');
  if(!Number.isFinite(a)||!Number.isFinite(b))return 0;
  const diff=Math.floor((b-a)/86_400_000)+1;
  return diff>0?diff:0;
}

export function projectBurnProjection(actualCents:number,startDate:string,endDate:string,asOfDate:string):number|null{
  if(!Number.isFinite(actualCents)||actualCents<0)return null;
  if(actualCents===0)return 0;
  if(asOfDate<startDate)return actualCents;
  if(asOfDate>=endDate)return actualCents;
  const elapsed=calendarDaysInclusive(startDate,asOfDate);
  const total=calendarDaysInclusive(startDate,endDate);
  if(elapsed<=0||total<=0)return actualCents;
  return Number(divHalfUp(BigInt(actualCents)*BigInt(total),BigInt(elapsed)));
}

/**
 * Consumed share in integer basis points (1% = 100 bp), half-up.
 * Comparison for alerts must use these integers — never a rounded display percent.
 */
export function consumedBasisPoints(actualCents:number,committedCents:number,revisedCents:number):number|null{
  if(revisedCents<=0)return null;
  const used=BigInt(actualCents+committedCents);
  return Number(divHalfUp(used*10_000n,BigInt(revisedCents)));
}

/** Display percent with two decimals derived from basis points (e.g. 8999 bp → 89.99). */
export function consumedPercent(actualCents:number,committedCents:number,revisedCents:number):number|null{
  const bp=consumedBasisPoints(actualCents,committedCents,revisedCents);
  return bp==null?null:bp/100;
}

export function alertFor(actualCents:number,committedCents:number,revisedCents:number):JobCostAlert{
  if(revisedCents<=0)return 'NO_BUDGET';
  const used=actualCents+committedCents;
  if(used>revisedCents)return 'OVER';
  // Integer bp compare: 89.99% (8999 bp) stays OK; 90.00% (9000 bp) is WARN.
  if(used*10_000>=revisedCents*WARN_BP)return 'WARN';
  return 'OK';
}

export function enrichJobCostRow(input:JobCostRowInput,startDate:string,endDate:string,asOfDate:string):JobCostRow{
  const budgetedCents=Math.trunc(input.budgetedCents);
  const coImpactCents=Math.trunc(input.coImpactCents);
  const actualCents=Math.trunc(input.actualCents);
  const committedCents=Math.trunc(input.committedCents);
  const revisedCents=budgetedCents+coImpactCents;
  const alert=alertFor(actualCents,committedCents,revisedCents);
  const remainingCents=revisedCents<=0?null:revisedCents-actualCents-committedCents;
  const consumedBp=consumedBasisPoints(actualCents,committedCents,revisedCents);
  const consumedPct=consumedBp==null?null:consumedBp/100;
  const projectedFinalCents=projectBurnProjection(actualCents,startDate,endDate,asOfDate);
  return {
    ...input,
    budgetedCents,coImpactCents,actualCents,committedCents,
    revisedCents,remainingCents,consumedPct,consumedBp,alert,projectedFinalCents,
  };
}

export function sumJobCostRows(rows:JobCostRowInput[],startDate:string,endDate:string,asOfDate:string):JobCostRow{
  const totals:JobCostRowInput={
    costCodeId:null,
    code:'TOTAL',
    description:'Project total',
    category:'UNALLOCATED',
    budgetedCents:rows.reduce((n,r)=>n+Math.trunc(r.budgetedCents),0),
    coImpactCents:rows.reduce((n,r)=>n+Math.trunc(r.coImpactCents),0),
    actualCents:rows.reduce((n,r)=>n+Math.trunc(r.actualCents),0),
    committedCents:rows.reduce((n,r)=>n+Math.trunc(r.committedCents),0),
  };
  return enrichJobCostRow(totals,startDate,endDate,asOfDate);
}

export function buildJobCostPanel(input:{
  projectId:string;
  projectName:string;
  projectCode:string;
  startDate:string;
  endDate:string;
  asOfDate:string;
  rows:JobCostRowInput[];
}):JobCostPanel{
  const rows=input.rows.map(r=>enrichJobCostRow(r,input.startDate,input.endDate,input.asOfDate));
  const totals=sumJobCostRows(input.rows,input.startDate,input.endDate,input.asOfDate);
  const hasBudget=rows.some(r=>r.budgetedCents>0)||totals.budgetedCents>0;
  // Project without budget: force explicit NO_BUDGET on totals (rows already NO_BUDGET when revised≤0).
  if(!hasBudget)totals.alert='NO_BUDGET';
  return {
    projectId:input.projectId,
    projectName:input.projectName,
    projectCode:input.projectCode,
    hasBudget,
    startDate:input.startDate,
    endDate:input.endDate,
    asOfDate:input.asOfDate,
    projectionMethod:PROJECTION_METHOD,
    roundingRule:ROUNDING_RULE,
    totals,
    rows,
  };
}

/** Remaining PO commitment: (qty − received) × unitCost in cents. */
export function committedPoCents(quantity:number|string,receivedQty:number|string,unitCost:number|string):number{
  const remaining=subDecimals(quantity,receivedQty);
  if(remaining==='0')return 0;
  return calculateCents(remaining,unitCost);
}

/** Subtract two non-negative decimals via scaled BigInt (4 dp). */
export function subDecimals(a:number|string,b:number|string):string{
  const diff=decimalToScaledInt(a,4)-decimalToScaledInt(b,4);
  if(diff<=0n)return '0';
  const s=diff.toString().padStart(5,'0');
  const whole=s.slice(0,-4)||'0';
  const frac=s.slice(-4).replace(/0+$/,'');
  return whole+(frac?'.'+frac:'');
}

/** Received PO actual: receivedQty × unitCost. */
export function receivedPoCents(receivedQty:number|string,unitCost:number|string):number{
  const scaled=decimalToScaledInt(receivedQty,4);
  if(scaled<=0n)return 0;
  return calculateCents(receivedQty,unitCost);
}

export function budgetAmountToCents(amountDollars:number|string):number{
  return dollarsToCents(amountDollars);
}

/** Next PO number ignoring nulls (COALESCE(MAX(poNumber),0)+1). */
export function nextPoNumberFromMax(maxPoNumber:number|null|undefined):number{
  const max=typeof maxPoNumber==='number'&&Number.isFinite(maxPoNumber)?Math.trunc(maxPoNumber):0;
  return Math.max(0,max)+1;
}

/** True when DELETE must be refused (409 → inactivate). */
export function costCodeDeleteBlocked(usage:{
  budgetedCents:number;
  timesheets:number;
  purchaseOrders:number;
  materialUsage:number;
  changeOrderLines:boolean;
}):boolean{
  return usage.budgetedCents>0
    ||usage.timesheets>0
    ||usage.purchaseOrders>0
    ||usage.materialUsage>0
    ||usage.changeOrderLines;
}

function csvCell(value:unknown){
  let s=String(value??'');
  if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}

function formatPct(pct:number|null){
  if(pct==null)return '';
  return Number.isInteger(pct)?String(pct):pct.toFixed(2).replace(/\.?0+$/,'');
}

export function jobCostPanelToCsv(panel:JobCostPanel,headers?:string[]):string{
  const header=headers??['Cost code','Description','Category','Budgeted CAD','CO impact CAD','Revised CAD','Committed CAD','Actual CAD','Remaining CAD','Consumed %','Alert','Projected final CAD'];
  const line=(r:JobCostRow)=>[
    r.code,
    r.description,
    r.category,
    (r.budgetedCents/100).toFixed(2),
    (r.coImpactCents/100).toFixed(2),
    (r.revisedCents/100).toFixed(2),
    (r.committedCents/100).toFixed(2),
    (r.actualCents/100).toFixed(2),
    r.remainingCents==null?'':(r.remainingCents/100).toFixed(2),
    formatPct(r.consumedPct),
    r.alert,
    r.projectedFinalCents==null?'':(r.projectedFinalCents/100).toFixed(2),
  ];
  const rows=[header,line(panel.totals),...panel.rows.map(line)];
  return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
}
