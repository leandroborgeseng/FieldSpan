/** Pure helpers for workflow decisions and batch approvals (testable without DB). */

export type BatchItemInput={id:string;version:number;status:string;note?:string;receivedQty?:number};
export type BatchItemResult={id:string;ok:boolean;error?:string;from?:string;to?:string};

export function nextDecisionNote(current:string|null|undefined,incoming:string|undefined,toStatus:string):string|null|undefined{
  // Preserve prior return reasons when approving / ordering without a new note.
  if(typeof incoming==='string'&&incoming.trim())return incoming.trim();
  if(toStatus==='RETURNED')return undefined; // caller must reject empty return notes
  return current??null;
}

export function requireReturnNote(toStatus:string,note:string|undefined){
  if(toStatus==='RETURNED'&&!(typeof note==='string'&&note.trim())){
    return 'Provide a reason for returning this record.';
  }
  return null;
}

export function summarizeBatch(results:BatchItemResult[]){
  const ok=results.filter(r=>r.ok).length;
  const failed=results.length-ok;
  return {total:results.length,ok,failed,results};
}

export function approvalTabs(counts:{timesheets:number;purchaseOrders:number;safety:number;dailyLogs?:number;changeOrders?:number}){
  return [
    {key:'timesheets' as const,label:'Timesheets',count:counts.timesheets},
    {key:'purchase-orders' as const,label:'Purchase orders',count:counts.purchaseOrders},
    {key:'safety' as const,label:'JHAs',count:counts.safety},
    {key:'daily-logs' as const,label:'Daily logs',count:counts.dailyLogs??0},
    {key:'change-orders' as const,label:'Change orders',count:counts.changeOrders??0},
  ];
}

export function formatPoNumber(poNumber:number|null|undefined,id:string){
  if(typeof poNumber==='number'&&poNumber>0)return 'PO-'+String(poNumber).padStart(4,'0');
  return 'PO-'+id.slice(-6).toUpperCase();
}
