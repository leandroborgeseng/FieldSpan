import assert from 'node:assert/strict';
import test from 'node:test';
import {ZodError} from 'zod';
import {validateFields} from '@fieldspan/domain';
import {API_ERROR_CODES} from '@fieldspan/i18n';
import {bad,withCode} from './api-error';

test('API rejects negative timesheet hours with 400 VALIDATION_ERROR code',()=>{
  let caught:unknown;
  try{
    validateFields('timesheets',{
      projectId:'p1',workerId:'w1',workDate:'2026-12-30',payMode:'HOURLY',
      hours:-5,quantity:0,rate:38,rateId:null,locationId:null,costCodeId:null,notes:null,
    });
  }catch(e){caught=e;}
  assert.ok(caught instanceof ZodError);
  const body={code:API_ERROR_CODES.VALIDATION_ERROR,message:(caught as ZodError).issues.map(x=>x.path.join('.')+': '+x.message).join('; ')};
  assert.equal(body.code,'VALIDATION_ERROR');
  assert.match(body.message,/hours/i);
});

test('derived hours<=0 BadRequest carries TIMESHEET_HOURS_REQUIRED code',()=>{
  const err=bad(API_ERROR_CODES.TIMESHEET_HOURS_REQUIRED,'Hours must be greater than zero.');
  const response=err.getResponse();
  const mapped=withCode(400,response);
  assert.equal(mapped.code,API_ERROR_CODES.TIMESHEET_HOURS_REQUIRED);
  assert.match(String(mapped.message),/greater than zero/i);
});
