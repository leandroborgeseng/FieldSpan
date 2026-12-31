import {BadRequestException,ConflictException,ForbiddenException,NotFoundException,UnauthorizedException} from '@nestjs/common';
import {API_ERROR_CODES,apiErrorBody,type ApiErrorCode} from '@fieldspan/i18n';

export {API_ERROR_CODES};

type Extra={field?:string;n?:number|string};

export const bad=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new BadRequestException(apiErrorBody(code,message,extra));
export const conflict=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new ConflictException(apiErrorBody(code,message,extra));
export const forbidden=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new ForbiddenException(apiErrorBody(code,message,extra));
export const notFound=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new NotFoundException(apiErrorBody(code,message,extra));
export const unauthorized=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new UnauthorizedException(apiErrorBody(code,message,extra));

export function codeForStatus(status:number):string{
  if(status===400)return API_ERROR_CODES.VALIDATION_ERROR;
  if(status===401)return API_ERROR_CODES.PLEASE_SIGN_IN;
  if(status===403)return API_ERROR_CODES.FORBIDDEN;
  if(status===404)return API_ERROR_CODES.NOT_FOUND;
  if(status===409)return API_ERROR_CODES.RECORD_CHANGED;
  return API_ERROR_CODES.INTERNAL_ERROR;
}

/** Map well-known English fallback messages onto stable codes when callers omitted `code`. */
export function codeFromMessage(message:string,status:number):string{
  const m=message.toLowerCase();
  if(m.includes('daily log already exists'))return API_ERROR_CODES.DAILY_LOG_DUPLICATE;
  if(m.includes('cost code with this code already exists'))return API_ERROR_CODES.COST_CODE_DUPLICATE;
  if(m.includes('submitted, approved or closed daily logs'))return API_ERROR_CODES.DAILY_LOG_LOCKED;
  if(m.includes('submitted or approved records are locked'))return API_ERROR_CODES.RECORD_LOCKED;
  if(m.includes('only draft change orders can be edited'))return API_ERROR_CODES.CHANGE_ORDER_DRAFT_ONLY;
  if(m.includes('only draft or returned daily logs can refresh'))return API_ERROR_CODES.DAILY_LOG_REFRESH;
  if(m.includes('photos can only be added'))return API_ERROR_CODES.PHOTO_DRAFT_ONLY;
  if(m.includes('attachments can only be added'))return API_ERROR_CODES.ATTACH_DRAFT_ONLY;
  if(m.includes('project not found'))return API_ERROR_CODES.PROJECT_NOT_FOUND;
  if(m.includes('record not found')||m.includes('attachment not found')||m.includes('resource not found')||m.includes('cannot delete'))return API_ERROR_CODES.NOT_FOUND;
  if(m.includes('you do not have permission')||m.includes('administrator access')||m.includes('manager access'))return API_ERROR_CODES.FORBIDDEN;
  if(m.includes('record changed')||m.includes('edited elsewhere'))return API_ERROR_CODES.RECORD_CHANGED;
  if(m.includes('status change is not available'))return API_ERROR_CODES.STATUS_UNAVAILABLE;
  if(m.includes('cost code is in use'))return API_ERROR_CODES.COST_CODE_IN_USE;
  if(m.includes('version is required'))return API_ERROR_CODES.VERSION_REQUIRED;
  if(m.includes('do not send a version'))return API_ERROR_CODES.NO_VERSION_ON_CREATE;
  if(m.includes('invalid line items'))return API_ERROR_CODES.INVALID_LINE_ITEMS;
  if(m.includes('receive materials after'))return API_ERROR_CODES.RECEIVE_AFTER_APPROVE;
  if(m.includes('schedule impact must'))return API_ERROR_CODES.SCHEDULE_IMPACT;
  if(m.includes('piecework requires'))return API_ERROR_CODES.PIECEWORK_REQUIRED;
  return codeForStatus(status);
}

export function withCode(status:number,payload:unknown){
  if(typeof payload==='string'){
    return {code:codeFromMessage(payload,status),message:payload};
  }
  if(payload&&typeof payload==='object'&&!Array.isArray(payload)){
    const body=payload as Record<string,unknown>;
    const message=typeof body.message==='string'?body.message
      :Array.isArray(body.message)?body.message.map(String).join('; ')
      :typeof body.error==='string'?body.error
      :'Request failed.';
    const code=typeof body.code==='string'&&body.code?body.code:codeFromMessage(message,status);
    return {...body,code,message};
  }
  return {code:codeForStatus(status),message:'Request failed.'};
}
