import assert from 'node:assert/strict';
import test from 'node:test';
import {API_ERROR_CODES,codeFromMessage,withCode} from './api-error';

test('409 daily log duplicate maps to DAILY_LOG_DUPLICATE',()=>{
  const body=withCode(409,'A daily log already exists for this project and date.');
  assert.equal(body.code,API_ERROR_CODES.DAILY_LOG_DUPLICATE);
});

test('404 string maps to NOT_FOUND',()=>{
  const body=withCode(404,'Record not found.');
  assert.equal(body.code,API_ERROR_CODES.NOT_FOUND);
});

test('403 permission maps to FORBIDDEN',()=>{
  const body=withCode(403,'You do not have permission for this operation.');
  assert.equal(body.code,API_ERROR_CODES.FORBIDDEN);
});

test('400 without known message uses VALIDATION_ERROR',()=>{
  const body=withCode(400,'Enter a valid cumulative received quantity.');
  assert.equal(body.code,API_ERROR_CODES.VALIDATION_ERROR);
});

test('unknown code on payload is preserved; unknown message falls back by status',()=>{
  const kept=withCode(400,{code:'CUSTOM_X',message:'Something odd'});
  assert.equal(kept.code,'CUSTOM_X');
  assert.equal(codeFromMessage('totally unrecognized failure',500),API_ERROR_CODES.INTERNAL_ERROR);
  assert.equal(withCode(500,{}).code,API_ERROR_CODES.INTERNAL_ERROR);
});
