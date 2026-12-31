import {parseLocaleNumber,type AppLocale} from '@fieldspan/i18n';

export type TimesheetPayloadErrors={
  projectRequired:string;
  workerRequired:string;
  workDateRequired:string;
  hoursRequired:string;
  rateRequired:string;
  quantityRequired:string;
  rateIdRequired:string;
  invalidNumber?:string;
  hoursPositive?:string;
  quantityPositive?:string;
};

const enErrors:TimesheetPayloadErrors={
  projectRequired:'Project is required.',
  workerRequired:'Worker is required.',
  workDateRequired:'Work date is required.',
  hoursRequired:'Hours worked is required.',
  rateRequired:'Hourly rate is required.',
  quantityRequired:'Piecework quantity is required.',
  rateIdRequired:'Trade / rate code is required.',
  invalidNumber:'Enter a valid number.',
  hoursPositive:'Hours must be greater than zero.',
  quantityPositive:'Quantity must be greater than zero.',
};

/** Timesheet create/update payload with mode-neutral fields the API always requires. */
export function buildTimesheetCreatePayload(
  values:Record<string,unknown>,
  workerRateLocked=false,
  locale:AppLocale='en',
  errors:TimesheetPayloadErrors=enErrors,
):Record<string,unknown>{
  const payMode=values.payMode==='PIECEWORK'?'PIECEWORK':'HOURLY';
  const invalid=errors.invalidNumber||enErrors.invalidNumber!;
  const num=(v:unknown,requiredEmptyMessage:string)=>{
    if(v===''||v===null||v===undefined)throw new Error(requiredEmptyMessage);
    const n=parseLocaleNumber(v,locale);
    if(n===null)throw new Error(invalid);
    return n;
  };
  const data:Record<string,unknown>={
    projectId:values.projectId??null,
    workerId:values.workerId??null,
    locationId:values.locationId===''?null:values.locationId??null,
    workDate:values.workDate??null,
    payMode,
    // API always requires both; send the inactive mode as 0.
    hours:payMode==='PIECEWORK'?0:num(values.hours,errors.hoursRequired),
    quantity:payMode==='HOURLY'?0:num(values.quantity,errors.quantityRequired),
    rateId:payMode==='HOURLY'?null:(values.rateId===''?null:values.rateId??null),
    rate:workerRateLocked||payMode==='PIECEWORK'?0:num(values.rate,errors.rateRequired),
    notes:values.notes===''?null:values.notes??null,
  };
  if(data.projectId==null)throw new Error(errors.projectRequired);
  if(data.workerId==null)throw new Error(errors.workerRequired);
  if(data.workDate==null)throw new Error(errors.workDateRequired);
  if(payMode==='HOURLY'&&Number(data.hours)<=0){
    throw new Error(errors.hoursPositive||errors.hoursRequired);
  }
  if(payMode==='PIECEWORK'&&Number(data.quantity)<=0){
    throw new Error(errors.quantityPositive||errors.quantityRequired);
  }
  if(payMode==='PIECEWORK'&&!data.rateId)throw new Error(errors.rateIdRequired);
  return data;
}
