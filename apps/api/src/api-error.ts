import {BadRequestException,ConflictException,ForbiddenException,NotFoundException,UnauthorizedException} from '@nestjs/common';
import {API_ERROR_CODES,apiErrorBody,type ApiErrorCode} from '@fieldspan/i18n';

export {API_ERROR_CODES};

type Extra={field?:string;n?:number|string};

export const bad=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new BadRequestException(apiErrorBody(code,message,extra));
export const conflict=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new ConflictException(apiErrorBody(code,message,extra));
export const forbidden=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new ForbiddenException(apiErrorBody(code,message,extra));
export const notFound=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new NotFoundException(apiErrorBody(code,message,extra));
export const unauthorized=(code:ApiErrorCode|string,message:string,extra?:Extra)=>new UnauthorizedException(apiErrorBody(code,message,extra));
