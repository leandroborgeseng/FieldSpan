import {parseLocaleNumber,type AppLocale} from '@fieldspan/i18n';

export type TimesheetPayloadErrors={
  projectRequired:string;
  workerRequired:string;
  workDateRequired:string;
  hoursRequired:string;
  rateRequired:string;
  quantityRequired:string;
  rateIdRequired:string;
};

const enErrors:TimesheetPayloadErrors={
  projectRequired:'Project is required.',
  workerRequired:'Worker is required.',
  workDateRequired:'Work date is required.',
  hoursRequired:'Hours worked is required.',
  rateRequired:'Hourly rate is required.',
  quantityRequired:'Piecework quantity is required.',
  rateIdRequired:'Trade / rate code is required.',
};

/** Timesheet create/update payload with mode-neutral fields the API always requires. */
export function buildTimesheetCreatePayload(
  values:Record<string,unknown>,
  workerRateLocked=false,
  locale:AppLocale='en',
  errors:TimesheetPayloadErrors=enErrors,
):Record<string,unknown>{
  const payMode=values.payMode==='PIECEWORK'?'PIECEWORK':'HOURLY';
  const num=(v:unknown)=>{
    if(v===''||v===null||v===undefined)return null;
    return parseLocaleNumber(v,locale);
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
  if(data.projectId==null)throw new Error(errors.projectRequired);
  if(data.workerId==null)throw new Error(errors.workerRequired);
  if(data.workDate==null)throw new Error(errors.workDateRequired);
  if(payMode==='HOURLY'&&(data.hours===null||Number(data.hours)<=0))throw new Error(errors.hoursRequired);
  if(payMode==='HOURLY'&&!workerRateLocked&&data.rate===null)throw new Error(errors.rateRequired);
  if(payMode==='PIECEWORK'&&(data.quantity===null||Number(data.quantity)<=0))throw new Error(errors.quantityRequired);
  if(payMode==='PIECEWORK'&&!data.rateId)throw new Error(errors.rateIdRequired);
  return data;
}
