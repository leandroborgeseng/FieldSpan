import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { Module, Catch, ArgumentsHost, ExceptionFilter, HttpException, HttpStatus, Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule, SkipThrottle } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { json, type Request,type Response,type NextFunction } from 'express';
import { Db } from './db';
import { AuthController,SessionGuard } from './security';
import { RecordController,RecordService } from './records';
import { WorkspaceController } from './workspace';

import {API_ERROR_CODES,withCode} from './api-error';

@Catch()
class ApiErrors implements ExceptionFilter {
 catch(error:unknown,host:ArgumentsHost){
  const res=host.switchToHttp().getResponse<Response>();
  if(error instanceof HttpException){
    const status=error.getStatus();
    res.status(status).json(withCode(status,error.getResponse()));
    return;
  }
  if(error instanceof ZodError){
    res.status(400).json({code:API_ERROR_CODES.VALIDATION_ERROR,message:error.issues.map(x=>x.path.join('.')+': '+x.message).join('; ')});
    return;
  }
  if(error instanceof Prisma.PrismaClientKnownRequestError){
    const status=['P2002','P2003','P2034'].includes(error.code)?409:error.code==='P2025'?404:500;
    const message=status===409?'Record conflicts with existing data.':status===404?'Record not found.':'Database request failed.';
    const code=status===409?API_ERROR_CODES.RECORD_CHANGED:status===404?API_ERROR_CODES.NOT_FOUND:API_ERROR_CODES.DATABASE;
    res.status(status).json({code,message});
    return;
  }
  console.error(error instanceof Error?error.message:'Unknown API failure');
  res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({code:API_ERROR_CODES.INTERNAL_ERROR,message:'An unexpected error occurred.'});
 }
}
@Controller('health')
class HealthController {
 constructor(@Inject(Db) private readonly db:Db){}
 @Get() @SkipThrottle()
 async health(){
  try { await this.db.$queryRaw`SELECT 1`; }
  catch { throw new ServiceUnavailableException('Database unavailable.'); }
  return {status:'ok',service:'fieldspan-api'};
 }
}
@Module({
 imports:[JwtModule.register({secret:process.env.JWT_SECRET}),ThrottlerModule.forRoot([{ttl:60000,limit:120}])],
 controllers:[AuthController,RecordController,WorkspaceController,HealthController],
 providers:[Db,SessionGuard,RecordService,{provide:APP_GUARD,useClass:ThrottlerGuard}]
})
class AppModule {}
async function main(){
 if(!process.env.DATABASE_URL||!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32||process.env.JWT_SECRET.startsWith('CHANGE'))throw Error('Set DATABASE_URL and a random JWT_SECRET (minimum 32 characters) in apps/api/.env.');
 if(process.env.NODE_ENV==='production'&&process.env.COOKIE_SECURE!=='true')throw Error('Production requires COOKIE_SECURE=true and HTTPS.');
 const app=await NestFactory.create(AppModule,{bodyParser:false});
 app.setGlobalPrefix('api');app.enableShutdownHooks();
 app.use(helmet());app.use(cookieParser());app.use(json({limit:'8mb'}));
 app.use((req:Request,res:Response,next:NextFunction)=>{
  res.setHeader('Cache-Control','no-store');
  const origin=req.headers.origin;const allowed=process.env.APP_ORIGIN||'http://localhost:3000';
  if(!['GET','HEAD','OPTIONS'].includes(req.method)&&origin&&origin!==allowed)return res.status(403).json({code:API_ERROR_CODES.FORBIDDEN,message:'Origin not allowed.'});
  next();
 });
 app.useGlobalFilters(new ApiErrors());
 await app.listen(Number(process.env.PORT||4000),process.env.HOST||'127.0.0.1');
}
main().catch(e=>{console.error(e.message);process.exit(1);});
