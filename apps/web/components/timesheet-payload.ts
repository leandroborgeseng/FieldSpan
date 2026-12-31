/** Timesheet create/update payload with mode-neutral fields the API always requires. */
export function buildTimesheetCreatePayload(
  values:Record<string,unknown>,
  workerRateLocked=false,
):Record<string,unknown>{
  const payMode=values.payMode==='PIECEWORK'?'PIECEWORK':'HOURLY';
  const num=(v:unknown)=>{
    if(v===''||v===null||v===undefined)return null;
    const n=Number(v);
    return Number.isFinite(n)?n:null;
  };
  const data:Record<string,unknown>={
    projectId:values.projectId??null,
    workerId:values.workerId??null,
    locationId:values.locationId===''?null:values.locationId??null,
    workDate:values.workDate??null,
    payMode,
    // API always requires both; send the inactive mode as 0.
    hours:payMode==='PIECEWORK'?0:num(values.hours),
    quantity:payMode==='HOURLY'?0:num(values.quantity),
    rateId:payMode==='HOURLY'?null:(values.rateId===''?null:values.rateId??null),
    rate:workerRateLocked||payMode==='PIECEWORK'?0:num(values.rate),
    notes:values.notes===''?null:values.notes??null,
  };
  if(data.projectId==null)throw new Error('Project is required.');
  if(data.workerId==null)throw new Error('Worker is required.');
  if(data.workDate==null)throw new Error('Work date is required.');
  if(payMode==='HOURLY'&&(data.hours===null||Number(data.hours)<=0))throw new Error('Hours worked is required.');
  if(payMode==='HOURLY'&&!workerRateLocked&&data.rate===null)throw new Error('Hourly rate is required.');
  if(payMode==='PIECEWORK'&&(data.quantity===null||Number(data.quantity)<=0))throw new Error('Piecework quantity is required.');
  if(payMode==='PIECEWORK'&&!data.rateId)throw new Error('Trade / rate code is required.');
  return data;
}
