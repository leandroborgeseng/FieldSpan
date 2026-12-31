/** Pure helpers for change orders: line totals, numbering, contract value, PDF. */

import PDFDocument from 'pdfkit';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {calculateCents,dollarsToCents} from '@fieldspan/domain';
import {dailyLogFontPath,extractPdfText} from './daily-log';

export type ChangeOrderLineInput={
  description:string;
  quantity:number;
  unit:string;
  unitCost:number;
  unitPrice:number;
  costCodeId?:string|null;
};

export type ChangeOrderLine=ChangeOrderLineInput&{
  costCents:number;
  priceCents:number;
  costCodeId:string|null;
};

export type ChangeOrderPdfInput={
  number:number;
  title:string;
  description?:string|null;
  projectName:string;
  projectCode:string;
  status:string;
  scheduleImpactDays:number;
  lines:ChangeOrderLine[];
  costTotalCents:number;
  priceTotalCents:number;
  authorName?:string|null;
  decisionNote?:string|null;
  labels?:{
    title:string;titleLabel:string;status:string;author:string;schedule:string;days:string;
    description:string;lines:string;cost:string;price:string;costTotal:string;priceTotal:string;decision:string;
  };
};

export function formatCoNumber(n:number|null|undefined,id?:string){
  if(typeof n==='number'&&n>0)return 'CO-'+String(n).padStart(3,'0');
  if(id)return 'CO-'+id.slice(-6).toUpperCase();
  return 'CO-???';
}

export function nextCoNumber(last:number|null|undefined){
  return (typeof last==='number'&&last>0?last:0)+1;
}

/** Serialize concurrent allocation attempts into sequential unique numbers (pure helper for tests). */
export function allocateCoNumbers(count:number,startingAfter:number){
  const out:number[]=[];
  let n=startingAfter;
  for(let i=0;i<count;i++){n+=1;out.push(n);}
  return out;
}

type RawQuery= <T=unknown>(strings:TemplateStringsArray,...values:unknown[])=>Promise<T>;

/**
 * Allocate the next CO number for a project using an atomic counter row:
 * INSERT … ON CONFLICT DO UPDATE … RETURNING (nextNumber - 1).
 * Safe under concurrent creates; no max+1 race.
 */
export async function allocateNextCoNumber(raw:RawQuery,orgId:string,projectId:string):Promise<number>{
  const rows=await raw<{allocated:number|bigint}[]>`
    INSERT INTO "ProjectChangeOrderCounter" ("orgId","projectId","nextNumber")
    VALUES (${orgId},${projectId},2)
    ON CONFLICT ("orgId","projectId")
    DO UPDATE SET "nextNumber"="ProjectChangeOrderCounter"."nextNumber"+1
    RETURNING ("nextNumber"-1) AS "allocated"`;
  const n=Number(rows[0]?.allocated);
  if(!Number.isInteger(n)||n<1)throw new Error('Failed to allocate change order number.');
  return n;
}

export function normalizeLines(raw:unknown):ChangeOrderLine[]{
  if(!Array.isArray(raw))throw new Error('At least one line item is required.');
  if(raw.length===0)throw new Error('At least one line item is required.');
  if(raw.length>100)throw new Error('Too many line items.');
  return raw.map((item,index)=>{
    if(!item||typeof item!=='object')throw new Error('Line '+(index+1)+' is invalid.');
    const row=item as Record<string,unknown>;
    const description=String(row.description??'').trim();
    const unit=String(row.unit??'').trim()||'each';
    const quantity=Number(row.quantity);
    const unitCost=Number(row.unitCost);
    const unitPrice=Number(row.unitPrice);
    const costCodeRaw=row.costCodeId;
    const costCodeId=costCodeRaw==null||costCodeRaw===''?null:String(costCodeRaw);
    if(!description||description.length>500)throw new Error('Line '+(index+1)+' needs a description.');
    if(!Number.isFinite(quantity)||quantity<=0||quantity>1e7)throw new Error('Line '+(index+1)+' quantity must be positive.');
    if(!Number.isFinite(unitCost)||unitCost<0||unitCost>1e8)throw new Error('Line '+(index+1)+' unit cost is invalid.');
    if(!Number.isFinite(unitPrice)||unitPrice<0||unitPrice>1e8)throw new Error('Line '+(index+1)+' unit price is invalid.');
    // Pass original string/number through calculateCents (half-up BigInt) — no float product.
    const costCents=calculateCents(row.quantity as number|string,row.unitCost as number|string);
    const priceCents=calculateCents(row.quantity as number|string,row.unitPrice as number|string);
    return {description,quantity,unit,unitCost,unitPrice,costCents,priceCents,costCodeId};
  });
}

export function summarizeLines(lines:ChangeOrderLine[]){
  const costTotalCents=lines.reduce((n,l)=>n+l.costCents,0);
  const priceTotalCents=lines.reduce((n,l)=>n+l.priceCents,0);
  const scheduleImpactDays=0; // caller supplies impact separately
  return {costTotalCents,priceTotalCents,lineCount:lines.length,scheduleImpactDays};
}

export function revisedContractCents(originalValueDollars:number|string,approvedAmountCents:number){
  const originalCents=dollarsToCents(originalValueDollars??0);
  return originalCents+approvedAmountCents;
}

export function assertMutableChangeOrder(status:string){
  if(status==='SUBMITTED'||status==='APPROVED'||status==='REJECTED'||status==='VOID'){
    return 'Submitted, approved, rejected or void change orders are locked.';
  }
  return null;
}

export function requireRejectOrVoidNote(toStatus:string,note:string|undefined){
  if((toStatus==='REJECTED'||toStatus==='VOID')&&!(typeof note==='string'&&note.trim())){
    return 'Provide a reason for rejecting or voiding this change order.';
  }
  return null;
}

export function changeOrderFontPath(){
  try{return dailyLogFontPath();}
  catch{
    const candidates=[
      join(__dirname,'..','..','assets','fonts','DejaVuSans.ttf'),
      join(process.cwd(),'assets','fonts','DejaVuSans.ttf'),
      join(process.cwd(),'apps','api','assets','fonts','DejaVuSans.ttf'),
    ];
    for(const p of candidates)if(existsSync(p))return p;
    throw new Error('Bundled DejaVuSans.ttf not found under apps/api/assets/fonts');
  }
}

export function buildChangeOrderPdf(input:ChangeOrderPdfInput):Promise<Buffer>{
  return new Promise((resolve,reject)=>{
    try{
      const font=changeOrderFontPath();
      const doc=new PDFDocument({size:'LETTER',margin:48,autoFirstPage:true});
      const chunks:Buffer[]=[];
      doc.on('data',(c:Buffer)=>chunks.push(c));
      doc.on('error',reject);
      doc.on('end',()=>resolve(Buffer.concat(chunks)));
      const L=input.labels??{
        title:'FieldSpan — Change order '+formatCoNumber(input.number),titleLabel:'Title',status:'Status',author:'Author',
        schedule:'Schedule impact',days:'{n} day(s)'.replace('{n}',String(input.scheduleImpactDays)),
        description:'Description',lines:'Line items',cost:'cost',price:'price',costTotal:'Cost total',priceTotal:'Price total',decision:'Decision note',
      };
      doc.registerFont('Body',font);
      doc.font('Body').fontSize(14).text(L.title);
      doc.moveDown(0.4);
      doc.fontSize(11);
      const line=(s:string)=>doc.text(s,{width:516});
      line(input.projectName+' ('+input.projectCode+')');
      line(L.titleLabel+': '+input.title);
      line(L.status+': '+input.status+(input.authorName?' · '+L.author+': '+input.authorName:''));
      line(L.schedule+': '+(L.days.includes('__N__')?L.days.replace('__N__',String(input.scheduleImpactDays)):L.days.includes('{n}')?L.days.replace('{n}',String(input.scheduleImpactDays)):input.scheduleImpactDays+' day(s)'));
      if(input.description){doc.moveDown(0.2);line(L.description+': '+input.description);}
      doc.moveDown(0.3);
      line(L.lines);
      for(const l of input.lines){
        line('  - '+l.description+' · '+l.quantity+' '+l.unit+' · '+L.cost+' $'+l.unitCost.toFixed(2)+' · '+L.price+' $'+l.unitPrice.toFixed(2)+' · '+(l.priceCents/100).toFixed(2)+' CAD');
      }
      doc.moveDown(0.3);
      line(L.costTotal+': '+(input.costTotalCents/100).toFixed(2)+' CAD');
      line(L.priceTotal+': '+(input.priceTotalCents/100).toFixed(2)+' CAD');
      if(input.decisionNote)line(L.decision+': '+input.decisionNote);
      doc.end();
    }catch(e){reject(e);}
  });
}

export {extractPdfText};
