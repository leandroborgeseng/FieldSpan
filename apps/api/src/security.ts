import { CanActivate, ExecutionContext, Inject, Injectable, ForbiddenException, UnauthorizedException, Controller, Get, Post, Patch, Req, Res, Body, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';
import { Db } from './db';
import { randomBytes, createHash, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type {Request,Response} from 'express';
import { z } from 'zod';
import type {Role} from '@fieldspan/domain';
import {isEnabledLocale,normalizeLocale} from '@fieldspan/i18n';
import {API_ERROR_CODES,bad,unauthorized} from './api-error';
const scrypt=promisify(scryptCb);
export const digest=(token:string)=>createHash('sha256').update(token).digest('hex');
export async function hashPassword(password:string) {
 const salt=randomBytes(16).toString('hex');
 const hash=await scrypt(password,salt,64) as Buffer;
 return salt+':'+hash.toString('hex');
}
export async function verifyPassword(password:string,stored:string) {
 const [salt,hex]=stored.split(':'); if(!salt||!hex)return false;
 const expected=Buffer.from(hex,'hex'); const result=await scrypt(password,salt,64) as Buffer;
 return expected.length===result.length&&timingSafeEqual(expected,result);
}
export type Actor={id:string;orgId:string;role:Role;workerId:string|null;name:string;email:string;locale:string|null;organisation:{name:string;province:string;timezone:string;currency:string;language:string}};
export type AuthedRequest=Request&{actor:Actor;sid:string};
const selectActor={id:true,orgId:true,role:true,workerId:true,name:true,email:true,locale:true,organisation:{select:{name:true,province:true,timezone:true,currency:true,language:true}}} as const;
const options={httpOnly:true,secure:process.env.COOKIE_SECURE==='true',sameSite:'strict' as const,path:'/api'};
const accessMs=15*60*1000,refreshMs=7*24*60*60*1000;
@Injectable()
export class SessionGuard implements CanActivate {
 constructor(@Inject(Db)private db:Db,@Inject(JwtService)private jwt:JwtService){}
 async canActivate(context:ExecutionContext){
  const req=context.switchToHttp().getRequest<AuthedRequest>();
  try{
   const raw=req.cookies?.fs_access;
   if(typeof raw!=='string')throw Error();
   const payload=await this.jwt.verifyAsync<{sub:string;sid:string}>(raw,{algorithms:['HS256'],issuer:'fieldspan',audience:'fieldspan-web'});
   const session=await this.db.session.findFirst({where:{id:payload.sid,userId:payload.sub,revokedAt:null,expiresAt:{gt:new Date()},user:{active:true}},select:{user:{select:selectActor}}});
   if(!session)throw Error();
   req.actor=session.user;req.sid=payload.sid;return true;
  }catch{throw unauthorized(API_ERROR_CODES.PLEASE_SIGN_IN,'Please sign in.');}
 }
}
export function requireAdmin(actor:Actor){if(actor.role!=='ADMIN')throw forbiddenAdmin();}
export function requireManager(actor:Actor){if(actor.role==='WORKER')throw forbiddenManager();}
function forbiddenAdmin(){return new ForbiddenException({code:API_ERROR_CODES.ADMIN_REQUIRED,message:'Administrator access is required.'});}
function forbiddenManager(){return new ForbiddenException({code:API_ERROR_CODES.MANAGER_REQUIRED,message:'Manager access is required.'});}
@Controller('auth')
export class AuthController {
 constructor(@Inject(Db)private db:Db,@Inject(JwtService)private jwt:JwtService){}
 private async tokens(res:Response,userId:string,sid:string,refresh:string){
  const token=await this.jwt.signAsync({sub:userId,sid},{expiresIn:'15m',issuer:'fieldspan',audience:'fieldspan-web',algorithm:'HS256'});
  res.cookie('fs_access',token,{...options,maxAge:accessMs});
  res.cookie('fs_refresh',refresh,{...options,maxAge:refreshMs});
 }
 @Post('login') @Throttle({default:{limit:12,ttl:60000}})
 async login(@Body()body:unknown,@Res({passthrough:true})res:Response){
  const parsed=z.object({email:z.string().email().max(254),password:z.string().min(1).max(256)}).strict().safeParse(body);
  if(!parsed.success)throw unauthorized(API_ERROR_CODES.INVALID_CREDENTIALS,'Invalid email or password.');
  const user=await this.db.user.findUnique({where:{email:parsed.data.email.toLowerCase()}});
  const fallback='00000000000000000000000000000000:'+ '00'.repeat(64);
  const valid=await verifyPassword(parsed.data.password,user?.passwordHash??fallback);
  if(!user||!user.active||!valid)throw unauthorized(API_ERROR_CODES.INVALID_CREDENTIALS,'Invalid email or password.');
  const refresh=randomBytes(48).toString('base64url');
  const session=await this.db.session.create({data:{userId:user.id,tokenHash:digest(refresh),expiresAt:new Date(Date.now()+refreshMs)}});
  await this.db.auditLog.create({data:{orgId:user.orgId,actorId:user.id,action:'LOGIN',resource:'auth',recordId:user.id}});
  await this.tokens(res,user.id,session.id,refresh);
  return {ok:true};
 }
 @Post('refresh')
 async refresh(@Req()req:Request,@Res({passthrough:true})res:Response){
  const raw=req.cookies?.fs_refresh;if(typeof raw!=='string')throw new UnauthorizedException();
  const oldHash=digest(raw);const refresh=randomBytes(48).toString('base64url');
  const session=await this.db.$transaction(async tx=>{
   const row=await tx.session.findFirst({where:{tokenHash:oldHash,revokedAt:null,expiresAt:{gt:new Date()},user:{active:true}}});
   if(!row)throw new UnauthorizedException();
   const changed=await tx.session.updateMany({where:{id:row.id,tokenHash:oldHash,revokedAt:null},data:{tokenHash:digest(refresh),expiresAt:new Date(Date.now()+refreshMs)}});
   if(changed.count!==1)throw new UnauthorizedException();
   return row;
  });
  await this.tokens(res,session.userId,session.id,refresh);return {ok:true};
 }
 @Post('logout')
 async logout(@Req()req:Request,@Res({passthrough:true})res:Response){
  if(typeof req.cookies?.fs_refresh==='string')await this.db.session.updateMany({where:{tokenHash:digest(req.cookies.fs_refresh)},data:{revokedAt:new Date()}});
  res.clearCookie('fs_access',options);res.clearCookie('fs_refresh',options);return {ok:true};
 }
 @Get('me') @UseGuards(SessionGuard)
 me(@Req()req:AuthedRequest){return req.actor;}
 @Patch('locale') @UseGuards(SessionGuard)
 async locale(@Req()req:AuthedRequest,@Body()body:unknown){
  const p=z.object({locale:z.string().nullable()}).strict().parse(body);
  if(p.locale==null){
   const user=await this.db.user.update({where:{id:req.actor.id},data:{locale:null},select:selectActor});
   return user;
  }
  const next=normalizeLocale(p.locale);
  // Accept only ENABLED_LOCALES; registered-but-disabled (e.g. fr-CA) are rejected.
  if(!next||!isEnabledLocale(next))throw bad(API_ERROR_CODES.GENERIC,'Unsupported locale.');
  const user=await this.db.user.update({where:{id:req.actor.id},data:{locale:next},select:selectActor});
  return user;
 }
 @Post('password') @UseGuards(SessionGuard)
 async password(@Req()req:AuthedRequest,@Body()body:unknown){
  const p=z.object({current:z.string().min(1).max(256),password:z.string().min(12).max(256)}).strict().parse(body);
  const user=await this.db.user.findUniqueOrThrow({where:{id:req.actor.id}});
  if(!await verifyPassword(p.current,user.passwordHash))throw bad(API_ERROR_CODES.PASSWORD_MISMATCH,'Current password does not match.');
  await this.db.$transaction([this.db.user.update({where:{id:user.id},data:{passwordHash:await hashPassword(p.password)}}),this.db.session.updateMany({where:{userId:user.id},data:{revokedAt:new Date()}}),this.db.auditLog.create({data:{orgId:user.orgId,actorId:user.id,action:'PASSWORD_CHANGED',resource:'users',recordId:user.id}})]);
  return {ok:true};
 }
}
