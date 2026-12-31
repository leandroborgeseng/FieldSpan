/**
 * Job costing (N3): pure CAD-cent calculations for budget / revised / committed / actual.
 *
 * Projection method (documented): linear burn of cumulative *actual* cost from the
 * project startDate through the as-of date, extrapolated to endDate.
 *   projectedFinalCents = halfUp(actualCents * totalDays / elapsedDays)
 * when asOf is on/after start and before end; equals actual when the schedule is
 * complete or actual is zero. Uses calendar days (inclusive of start).
 * Rounding: half-up via @fieldspan/domain divHalfUp / calculateCents (no float).
 */

import {calculateCents,decimalToScaledInt,divHalfUp,dollarsToCents,type CostCategory} from '@fieldspan/domain';

export type JobCostAlert='OK'|'WARN'|'OVER';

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
  remainingCents:number;
  consumedPct:number|null;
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

const WARN_PCT=90;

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

export function alertFor(actualCents:number,committedCents:number,revisedCents:number):JobCostAlert{
  if(revisedCents<=0){
    if(actualCents+committedCents>0)return 'OVER';
    return 'OK';
  }
  const used=actualCents+committedCents;
  if(used>revisedCents)return 'OVER';
  const pct=Number(divHalfUp(BigInt(used)*100n,BigInt(revisedCents)));
  if(pct>=WARN_PCT)return 'WARN';
  return 'OK';
}

export function consumedPercent(actualCents:number,committedCents:number,revisedCents:number):number|null{
  if(revisedCents<=0)return null;
  return Number(divHalfUp(BigInt(actualCents+committedCents)*100n,BigInt(revisedCents)));
}

export function enrichJobCostRow(input:JobCostRowInput,startDate:string,endDate:string,asOfDate:string):JobCostRow{
  const budgetedCents=Math.trunc(input.budgetedCents);
  const coImpactCents=Math.trunc(input.coImpactCents);
  const actualCents=Math.trunc(input.actualCents);
  const committedCents=Math.trunc(input.committedCents);
  const revisedCents=budgetedCents+coImpactCents;
  const remainingCents=revisedCents-actualCents-committedCents;
  const consumedPct=consumedPercent(actualCents,committedCents,revisedCents);
  const alert=alertFor(actualCents,committedCents,revisedCents);
  const projectedFinalCents=projectBurnProjection(actualCents,startDate,endDate,asOfDate);
  return {
    ...input,
    budgetedCents,coImpactCents,actualCents,committedCents,
    revisedCents,remainingCents,consumedPct,alert,projectedFinalCents,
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
  const hasBudget=rows.some(r=>r.budgetedCents>0);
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

function csvCell(value:unknown){
  let s=String(value??'');
  if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}

export function jobCostPanelToCsv(panel:JobCostPanel):string{
  const header=['Cost code','Description','Category','Budgeted CAD','CO impact CAD','Revised CAD','Committed CAD','Actual CAD','Remaining CAD','Consumed %','Alert','Projected final CAD'];
  const line=(r:JobCostRow)=>[
    r.code,
    r.description,
    r.category,
    (r.budgetedCents/100).toFixed(2),
    (r.coImpactCents/100).toFixed(2),
    (r.revisedCents/100).toFixed(2),
    (r.committedCents/100).toFixed(2),
    (r.actualCents/100).toFixed(2),
    (r.remainingCents/100).toFixed(2),
    r.consumedPct==null?'':String(r.consumedPct),
    r.alert,
    r.projectedFinalCents==null?'':(r.projectedFinalCents/100).toFixed(2),
  ];
  const rows=[header,line(panel.totals),...panel.rows.map(line)];
  return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
}
