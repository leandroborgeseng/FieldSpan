import {BadRequestException,Body,ConflictException,Controller,Delete,ForbiddenException,Get,HttpException,Inject,Injectable,NotFoundException,Param,Patch,Post,Query,Req,Res,UseGuards} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import type {Response} from 'express';
import {calculateCents,costCategories,dollarsToCents,isResource,mayTransition,resources,validateFields,type CostCategory,type ResourceKey} from '@fieldspan/domain';
import {Db} from './db';
import {IdempotencyBusyError,withIdempotencyClaim} from './idempotency';
import {SessionGuard,type Actor,type AuthedRequest} from './security';
import {nextDecisionNote,requireReturnNote,summarizeBatch,type BatchItemInput} from './workflow';
import {assertMutableStatus,buildDailyLogPdf,fetchOpenMeteoWeather,labourFromTimesheets,requireCloseSignature,requireReopenNote,type LabourEntry} from './daily-log';
import {allocateNextCoNumber,assertMutableChangeOrder,buildChangeOrderPdf,formatCoNumber,normalizeLines,requireRejectOrVoidNote,revisedContractCents,summarizeLines,type ChangeOrderLine} from './change-order';
import {budgetAmountToCents,buildJobCostPanel,committedPoCents,costCodeDeleteBlocked,jobCostPanelToCsv,nextPoNumberFromMax,receivedPoCents,type JobCostRowInput} from './job-costing';
import {translate} from '@fieldspan/i18n';
import {actorLocale,changeOrderPdfLabels,dailyLogPdfLabels,jobCostCsvHeaders} from './locale';
import {API_ERROR_CODES,bad,conflict,forbidden,notFound} from './api-error';
// AuthedRequest used for Idempotency-Key replay on create/update/transition.

const models={
 clients:'client',projects:'project',locations:'location',workers:'worker',crews:'crew',assignments:'assignment',qualifications:'qualification',rates:'rate',timesheets:'timesheet',tasks:'task','work-orders':'workOrder',materials:'material','material-usage':'materialUsage',suppliers:'supplier','purchase-orders':'purchaseOrder',safety:'safetyAssessment',incidents:'incident',progress:'progressRecord',documents:'document','daily-logs':'dailyLog','change-orders':'changeOrder','cost-codes':'costCode',
} as const;
type Tx=Prisma.TransactionClient;
type Row=Record<string,any> & {id:string;orgId:string;version:number}; // Dynamic delegate selected exclusively from the typed whitelist.
type Delegate={findMany:(args:any)=>Promise<Row[]>;findFirst:(args:any)=>Promise<Row|null>;count:(args:any)=>Promise<number>;create:(args:any)=>Promise<Row>;updateMany:(args:any)=>Promise<{count:number}>;delete:(args:any)=>Promise<Row>};
const model=(tx:Tx,key:ResourceKey)=>tx[models[key]] as unknown as Delegate;
const select=(key:ResourceKey)=>{
 const result:Record<string,boolean>={id:true,orgId:true,createdAt:true,updatedAt:true,createdBy:true,version:true};
 for(const f of resources[key].fields)result[f.key]=true;
 if(resources[key].statuses)Object.assign(result,{status:true,decisionNote:true,approvedAt:true,approvedBy:true});
 if(['timesheets','material-usage','purchase-orders'].includes(key))result.amountCents=true;
 if(['timesheets','material-usage','purchase-orders'].includes(key))result.costCodeId=true;
 if(key==='purchase-orders')result.poNumber=true;
 if(key==='safety')result.signedAt=true;
 if(key==='documents')Object.assign(result,{fileName:true,mimeType:true});
 if(key==='daily-logs')Object.assign(result,{labourSnapshot:true,photos:true,closedAt:true,closedBy:true,workerId:true});
 if(key==='change-orders')Object.assign(result,{coNumber:true,lines:true,costTotalCents:true,priceTotalCents:true,attachments:true,scheduleImpactDays:true});
 if(key==='cost-codes'){delete result.budgetedAmount;result.budgetedCents=true;result.code=true;result.description=true;result.category=true;result.status=true;result.notes=true;result.projectId=true;}
 return result;
};
const version=z.number().int().positive();
const fieldInput=z.object({data:z.record(z.unknown()),version:version.optional()}).strict();
const denied=()=>forbidden(API_ERROR_CODES.FORBIDDEN,'You do not have permission for this operation.');
const n=(value:unknown)=>Number(value??0);
@Injectable()
export class RecordService{
 constructor(@Inject(Db)private db:Db){}
 async withIdempotency(req:AuthedRequest,method:string,path:string,run:()=>Promise<unknown>){
  const raw=req.headers['idempotency-key'];
  const key=Array.isArray(raw)?raw[0]:raw;
  try{
   return await withIdempotencyClaim(typeof key==='string'?key:null,{method,path},{
    find:async(k)=>{
     const row=await this.db.idempotencyRecord.findUnique({where:{orgId_userId_key:{orgId:req.actor.orgId,userId:req.actor.id,key:k}}});
     return row?{statusCode:row.statusCode,response:row.response}:null;
    },
    claim:async(k,meta)=>{
     await this.db.idempotencyRecord.create({
      data:{orgId:req.actor.orgId,userId:req.actor.id,key:k,method:meta.method,path:meta.path,statusCode:0,response:{status:'processing'} as Prisma.InputJsonValue},
     });
    },
    complete:async(k,response,statusCode=201)=>{
     await this.db.idempotencyRecord.update({
      where:{orgId_userId_key:{orgId:req.actor.orgId,userId:req.actor.id,key:k}},
      data:{statusCode,response:response as Prisma.InputJsonValue},
     });
    },
    release:async(k)=>{
     await this.db.idempotencyRecord.delete({where:{orgId_userId_key:{orgId:req.actor.orgId,userId:req.actor.id,key:k}}}).catch(()=>{});
    },
    isUniqueViolation:(e)=>e instanceof Prisma.PrismaClientKnownRequestError&&(e.code==='P2002'||String((e as {meta?:{code?:string}}).meta?.code??'')==='23505'),
   },run);
  }catch(e){
   if(e instanceof IdempotencyBusyError)throw new ConflictException(e.message);
   throw e;
  }
 }
 /** Sync field checks before claiming an idempotency key (avoids 500s on concurrent invalid payloads). */
 assertCreateInput(key:ResourceKey,a:Actor,body:unknown){
  const parsed=fieldInput.parse(body);if(parsed.version!==undefined)throw new BadRequestException('Do not send a version for new records.');
  if(a.role==='WORKER'&&!(resources[key].worker==='create'||resources[key].worker==='project'))throw denied();
  if(key==='cost-codes'&&a.role==='WORKER')throw denied();
  const raw={...parsed.data};
  if(a.role==='WORKER'){
   if(!a.workerId)throw denied();
   if(key!=='daily-logs')raw.workerId=a.workerId;
  }
  if(key==='change-orders'){
   try{normalizeLines(this.extractLines(raw));}
   catch(e){throw new BadRequestException(e instanceof Error?e.message:'Invalid line items.');}
  }
  const data=validateFields(key,raw);
  if(key==='purchase-orders'&&n(data.receivedQty)>0)throw new BadRequestException('Receive materials after the order is approved.');
  return data;
 }
 assertUpdateInput(key:ResourceKey,_a:Actor,body:unknown){
  const parsed=fieldInput.parse(body);if(!parsed.version)throw new BadRequestException('Record version is required.');
  const raw={...parsed.data};
  if(key==='change-orders'&&'lines' in raw){
   try{normalizeLines(this.extractLines(raw));}
   catch(e){throw new BadRequestException(e instanceof Error?e.message:'Invalid line items.');}
  }
  validateFields(key,raw,true);
  return parsed;
 }
 assertTransitionInput(body:unknown){
  return z.object({status:z.string().max(40),version,note:z.string().trim().max(1000).optional(),receivedQty:z.number().min(0).max(1e7).optional(),supervisorSignature:z.string().trim().max(240).optional()}).strict().parse(body);
 }
 private async projectIds(tx:Tx,a:Actor){
  if(!a.workerId)return [];
  const assignments=await tx.assignment.findMany({where:{orgId:a.orgId,workerId:a.workerId,status:'ACTIVE'},select:{projectId:true}});
  return assignments.map(x=>x.projectId);
 }
 private async scope(tx:Tx,key:ResourceKey,a:Actor){
  const org={orgId:a.orgId};if(a.role!=='WORKER')return org;
  if(!a.workerId)throw denied();
  const ids=await this.projectIds(tx,a);
  if(key==='workers')return {...org,id:a.workerId};
  if(key==='rates')return {...org,status:'ACTIVE'};
  if(key==='projects')return {...org,id:{in:ids}};
  if(key==='locations')return {...org,projectId:{in:ids}};
  if(key==='qualifications')return {...org,workerId:a.workerId};
  if(key==='assignments')return {...org,workerId:a.workerId};
  if(key==='daily-logs'||resources[key].worker==='project')return {...org,projectId:{in:ids}};
  if(resources[key].worker==='own'||resources[key].worker==='create')return {...org,workerId:a.workerId,projectId:{in:ids}};
  throw denied();
 }
 private async withAuthorNames(items:Row[]):Promise<Row[]>{
  const ids=[...new Set(items.map(i=>typeof i.createdBy==='string'?i.createdBy:null).filter((id):id is string=>!!id))];
  if(!ids.length)return items.map(i=>({...i,authorName:null}));
  const users=await this.db.user.findMany({where:{id:{in:ids}},select:{id:true,name:true,email:true}});
  const byId=new Map(users.map(u=>[u.id,u.name||u.email||null]));
  return items.map(i=>({...i,authorName:typeof i.createdBy==='string'?byId.get(i.createdBy)??null:null}));
 }
 async list(key:ResourceKey,a:Actor,offset=0,limit=100){
  if(key==='cost-codes'&&a.role==='WORKER')throw denied();
  const where=await this.scope(this.db,key,a);
  const delegate=model(this.db,key);
  const [items,total]=await Promise.all([delegate.findMany({where,select:select(key),orderBy:{createdAt:'desc'},skip:offset,take:limit}),delegate.count({where})]);
  if(a.role==='WORKER'&&key==='projects')for(const item of items)delete item.contractValue;
  if(key==='cost-codes')for(const item of items)(item as any).budgetedAmount=Number(item.budgetedCents??0)/100;
  if(key==='daily-logs'||key==='change-orders')return {items:await this.withAuthorNames(items as Row[]),total,offset,limit};
  return {items,total,offset,limit};
 }
 async one(tx:Tx,key:ResourceKey,a:Actor,id:string){
  if(key==='cost-codes'&&a.role==='WORKER')throw denied();
  const row=await model(tx,key).findFirst({where:{...await this.scope(tx,key,a),id},select:select(key)});
  if(!row)throw new NotFoundException('Record not found.');if(a.role==='WORKER'&&key==='projects')delete row.contractValue;
  if(key==='cost-codes')(row as any).budgetedAmount=Number(row.budgetedCents??0)/100;
  if(key==='daily-logs'||key==='change-orders'){
   const [enriched]=await this.withAuthorNames([row as Row]);
   return enriched;
  }
  return row;
 }
 async get(key:ResourceKey,a:Actor,id:string){return this.one(this.db,key,a,id);}
 async formOptions(key:ResourceKey,a:Actor){
  const values:Record<string,{id:string;label:string}[]>={};
  await Promise.all(resources[key].fields.filter(f=>f.ref).map(async f=>{
   try{const rows=await this.list(f.ref!,a,0,200);
    values[f.key]=rows.items.map(row=>({id:row.id,label:String(row.name??(row.code&&row.description?String(row.code)+' — '+String(row.description):null)??row.code??row.activity??(row.workDate?String(row.workDate)+' · '+String(row.projectId??'').slice(0,8):row.id))}));
   }catch(e){if(!(e instanceof ForbiddenException))throw e;values[f.key]=[];}
  }));return values;
 }
 private async audit(tx:Tx,a:Actor,key:ResourceKey,id:string,action:string,detail:Record<string,any>={}){
  await tx.auditLog.create({data:{orgId:a.orgId,actorId:a.id,resource:key,recordId:id,action,detail:detail as Prisma.InputJsonValue}});
 }
 private async workflowEvent(tx:Tx,a:Actor,key:ResourceKey,id:string,action:string,fromStatus:string|null,toStatus:string,note:string|null){
  await tx.workflowEvent.create({data:{orgId:a.orgId,resource:key,recordId:id,actorId:a.id,actorName:a.name,action,fromStatus,toStatus,note}});
 }
 async history(key:ResourceKey,a:Actor,id:string){
  await this.one(this.db,key,a,id);
  return this.db.workflowEvent.findMany({where:{orgId:a.orgId,resource:key,recordId:id},orderBy:{createdAt:'asc'}});
 }
 private async validateRelations(tx:Tx,key:ResourceKey,a:Actor,data:Record<string,any>,id?:string){
  for(const f of resources[key].fields.filter(f=>f.ref)){
   if(!data[f.key])continue;
   const related=await model(tx,f.ref!).findFirst({where:{id:data[f.key],orgId:a.orgId},select:select(f.ref!)});
   if(!related)throw new BadRequestException(f.label+' is invalid.');
   if(f.ref==='locations'&&data.projectId&&related.projectId!==data.projectId)throw new BadRequestException('Location must belong to the selected project.');
   if(f.ref==='tasks'&&data.projectId&&related.projectId!==data.projectId)throw new BadRequestException('Task must belong to the selected project.');
   if(key==='locations'&&f.key==='parentId'){
    const priority:Record<string,string[]>={Building:[],Floor:['Building'],Unit:['Floor'],'Common area':['Floor','Building']};
    if(related.id===id||!priority[data.kind]?.includes(related.kind))throw new BadRequestException('Invalid parent location type.');
   }
  }
  if(key==='locations'&&data.kind!=='Building'&&!data.parentId)throw new BadRequestException('Select a parent location.');
  if(key==='locations'&&data.kind==='Building'&&data.parentId)throw new BadRequestException('A building cannot have a parent.');
  if(a.role==='WORKER'&&data.projectId&&!(await this.projectIds(tx,a)).includes(data.projectId))throw denied();
  if(key==='projects'&&data.endDate<data.startDate)throw new BadRequestException('Target completion must follow start date.');
  if(key==='qualifications'&&data.expires&&data.expires<data.issued)throw new BadRequestException('Expiry must follow issue date.');
  if(['tasks','progress'].includes(key)&&n(data.completedQty)>n(data.targetQty))throw new BadRequestException('Completed quantity exceeds target.');
  if(key==='purchase-orders'&&n(data.receivedQty)>n(data.quantity))throw new BadRequestException('Received quantity exceeds order quantity.');
  if(key==='cost-codes'){
   if(data.category&&!costCategories.includes(data.category as CostCategory))throw new BadRequestException('Invalid cost category.');
   if(data.code&&!/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(String(data.code)))throw new BadRequestException('Cost code must be 1–32 alphanumeric characters.');
  }
  if(data.costCodeId&&data.projectId){
   const code=await tx.costCode.findFirst({where:{id:data.costCodeId,orgId:a.orgId},select:{projectId:true,status:true}});
   if(!code)throw new BadRequestException('Cost code is invalid.');
   if(code.projectId!==data.projectId)throw new BadRequestException('Cost code must belong to the selected project.');
  }
 }
 private async pullLabour(tx:Tx,orgId:string,projectId:string,workDate:string):Promise<LabourEntry[]>{
  const rows=await tx.timesheet.findMany({
   where:{orgId,projectId,workDate,status:{in:['SUBMITTED','APPROVED']}},
   select:{id:true,workerId:true,hours:true,quantity:true,payMode:true,status:true,worker:{select:{name:true,trade:true}}},
   orderBy:{createdAt:'asc'},
  });
  return labourFromTimesheets(rows);
 }
 private async maybeWeather(tx:Tx,a:Actor,data:Record<string,any>){
  if(data.weatherSource!=='OPEN_METEO'||!data.projectId)return data;
  const project=await tx.project.findUnique({where:{id_orgId:{id:data.projectId,orgId:a.orgId}},select:{city:true,province:true}});
  if(!project)return data;
  const wx=await fetchOpenMeteoWeather(project.city,project.province);
  if(wx.ok){
   data.weatherSummary=wx.summary;
   data.weatherTempC=wx.tempC;
   data.weatherNotes=data.weatherNotes||wx.notes;
  }
  // On failure keep manual fields; do not block create/update.
  return data;
 }
 private async derived(tx:Tx,key:ResourceKey,a:Actor,input:Record<string,any>,old?:Row){
  const data={...input};const all={...old,...data};
  if(key==='timesheets'){
   if(all.payMode==='HOURLY'){
    if(n(all.hours)<=0)throw bad(API_ERROR_CODES.TIMESHEET_HOURS_REQUIRED,'Hours must be greater than zero.');
    if(a.role==='WORKER'){
     const worker=await tx.worker.findUnique({where:{id_orgId:{id:all.workerId,orgId:a.orgId}}});
     if(!worker)throw denied();
     data.rate=worker.hourlyRate;
    }
    data.quantity=0;data.rateId=null;
   }else{
    if(n(all.quantity)<=0||!all.rateId)throw bad(API_ERROR_CODES.PIECEWORK_REQUIRED,'Piecework requires a positive quantity and a trade rate.');
    const rate=await tx.rate.findUnique({where:{id_orgId:{id:all.rateId,orgId:a.orgId}}});
    if(!rate||rate.payMode!=='PIECEWORK'||rate.status!=='ACTIVE')throw new BadRequestException('Select an active piecework rate.');
    data.rate=rate.rate;data.hours=0;
   }
   data.amountCents=calculateCents(all.payMode==='HOURLY'?n(data.hours??all.hours):n(data.quantity??all.quantity),n(data.rate??all.rate));
  }
  if(key==='material-usage'||key==='purchase-orders'){
   if(n(all.quantity)<=0)throw new BadRequestException('Quantity must be greater than zero.');
   data.amountCents=calculateCents(n(all.quantity),n(all.unitCost));
  }
  if(key==='daily-logs'){
   if(data.weatherTempC===''||data.weatherTempC===undefined)data.weatherTempC=null;
   if(data.occurrenceCategory==='NONE'){/* keep */}
   const projectId=String(all.projectId);const workDate=String(all.workDate);
   data.labourSnapshot=await this.pullLabour(tx,a.orgId,projectId,workDate);
   if(a.role==='WORKER'&&a.workerId)data.workerId=a.workerId;
   await this.maybeWeather(tx,a,data);
  }
  if(key==='change-orders'){
   const schedule=Math.trunc(Number(all.scheduleImpactDays??0));
   if(!Number.isFinite(schedule)||schedule<0||schedule>3650)throw new BadRequestException('Schedule impact must be between 0 and 3650 days.');
   data.scheduleImpactDays=schedule;
  }
  if(key==='cost-codes'){
   if(a.role==='WORKER')throw denied();
   const amount=data.budgetedAmount??(old as any)?.budgetedAmount??Number(old?.budgetedCents??0)/100;
   data.budgetedCents=budgetAmountToCents(amount as number|string);
   delete data.budgetedAmount;
  }
  return data;
 }
 private extractLines(data:Record<string,any>){
  const linesRaw=data.lines;
  delete data.lines;
  return linesRaw;
 }
 private async approvedChangeOrderCents(tx:Tx,orgId:string,projectId:string,excludeId?:string){
  const rows=await tx.changeOrder.findMany({
   where:{orgId,projectId,status:'APPROVED',...(excludeId?{id:{not:excludeId}}:{})},
   select:{priceTotalCents:true},
  });
  return rows.reduce((n,r)=>n+Number(r.priceTotalCents??0),0);
 }
 private async writeContractHistory(tx:Tx,a:Actor,projectId:string,changeOrderId:string,action:string,fromCents:number,toCents:number,note:string|null){
  await tx.projectContractValueHistory.create({
   data:{orgId:a.orgId,projectId,changeOrderId,actorId:a.id,actorName:a.name,action,fromCents,toCents,note},
  });
 }
 async create(key:ResourceKey,a:Actor,body:unknown){
  const parsed=fieldInput.parse(body);if(parsed.version!==undefined)throw new BadRequestException('Do not send a version for new records.');
  if(a.role==='WORKER'&&!(resources[key].worker==='create'||resources[key].worker==='project'))throw denied();
  if(key==='cost-codes'&&a.role==='WORKER')throw denied();
  const raw={...parsed.data};
  if(a.role==='WORKER'){
   if(!a.workerId)throw denied();
   if(key!=='daily-logs')raw.workerId=a.workerId;
  }
  let lines:ChangeOrderLine[]|undefined;
  if(key==='change-orders'){
   try{lines=normalizeLines(this.extractLines(raw));}
   catch(e){throw new BadRequestException(e instanceof Error?e.message:'Invalid line items.');}
  }
  const data=validateFields(key,raw);
  if(key==='purchase-orders'&&n(data.receivedQty)>0)throw new BadRequestException('Receive materials after the order is approved.');
  return this.db.$transaction(async tx=>{
   await this.validateRelations(tx,key,a,data);
   if(key==='change-orders'&&lines){
    for(const line of lines){
     if(!line.costCodeId)continue;
     const code=await tx.costCode.findFirst({where:{id:line.costCodeId,orgId:a.orgId},select:{projectId:true}});
     if(!code||code.projectId!==String(data.projectId))throw new BadRequestException('Cost code on a line must belong to the project.');
    }
   }
   const resolved=await this.derived(tx,key,a,data);
   if(key==='purchase-orders'){
    // COALESCE(MAX(poNumber),0)+1 — ignores null poNumber rows (NULLS LAST / aggregate max).
    const agg=await tx.purchaseOrder.aggregate({where:{orgId:a.orgId},_max:{poNumber:true}});
    resolved.poNumber=nextPoNumberFromMax(agg._max.poNumber);
   }
   if(key==='daily-logs'&&!resolved.photos)resolved.photos=[];
   if(key==='change-orders'&&lines){
    const totals=summarizeLines(lines);
    resolved.lines=lines;
    resolved.costTotalCents=totals.costTotalCents;
    resolved.priceTotalCents=totals.priceTotalCents;
    if(!resolved.attachments)resolved.attachments=[];
    resolved.coNumber=await allocateNextCoNumber((s,...v)=>tx.$queryRaw(s,...v),a.orgId,String(resolved.projectId));
   }
   try{
    const row=await model(tx,key).create({data:{...resolved,orgId:a.orgId,createdBy:a.id},select:select(key)});
    await this.audit(tx,a,key,row.id,'CREATE');
    await this.workflowEvent(tx,a,key,row.id,'CREATE',null,String(row.status??'DRAFT'),null);
    if(key==='cost-codes')(row as any).budgetedAmount=Number(row.budgetedCents??0)/100;
    return row;
   }catch(e){
    if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002'&&key==='daily-logs'){
     throw conflict(API_ERROR_CODES.DAILY_LOG_DUPLICATE,'A daily log already exists for this project and date.');
    }
    if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002'&&key==='cost-codes'){
     throw new ConflictException('A cost code with this code already exists on the project.');
    }
    throw e;
   }
  });
 }
 async update(key:ResourceKey,a:Actor,id:string,body:unknown){
  const parsed=fieldInput.parse(body);if(!parsed.version)throw new BadRequestException('Record version is required.');
  const raw={...parsed.data};
  let lines:ChangeOrderLine[]|undefined;
  if(key==='change-orders'&&'lines' in raw){
   try{lines=normalizeLines(this.extractLines(raw));}
   catch(e){throw new BadRequestException(e instanceof Error?e.message:'Invalid line items.');}
  }else if(key==='change-orders'){delete raw.lines;}
  const data=validateFields(key,raw,true);
  return this.db.$transaction(async tx=>{
   const old=await this.one(tx,key,a,id);
   if(old.version!==parsed.version)throw new ConflictException('This record was edited elsewhere. Refresh and try again.');
   if(key==='purchase-orders'&&('receivedQty'in data)&&n(data.receivedQty)!==n(old.receivedQty))throw new BadRequestException('Use the receive delivery action.');
   if(['timesheets','safety','purchase-orders'].includes(key)&&!['DRAFT','RETURNED'].includes(old.status))throw new ConflictException('Submitted or approved records are locked.');
   if(key==='daily-logs'){
    const lock=assertMutableStatus(String(old.status));
    if(lock&&!['DRAFT','RETURNED'].includes(String(old.status)))throw new ConflictException(lock);
    if(!['DRAFT','RETURNED'].includes(String(old.status)))throw new ConflictException('Submitted, approved or closed daily logs are locked.');
   }
   if(key==='change-orders'){
    const lock=assertMutableChangeOrder(String(old.status));
    if(lock)throw new ConflictException(lock);
    if(String(old.status)!=='DRAFT')throw new ConflictException('Only draft change orders can be edited.');
    delete (data as any).coNumber;delete (data as any).projectId;
   }
   if(a.role==='WORKER'){
    if(resources[key].worker==='create'||resources[key].worker==='project'){delete data.workerId;if(key==='timesheets')delete data.rate;}
    else if(['tasks','work-orders'].includes(key)){
     if(!['OPEN','IN_PROGRESS'].includes(old.status)||Object.keys(data).some(f=>!['notes','completedQty'].includes(f)))throw denied();
    }else throw denied();
   }
   await this.validateRelations(tx,key,a,{...old,...data},id);
   const resolved=await this.derived(tx,key,a,data,old);
   if(key==='change-orders'&&lines){
    const totals=summarizeLines(lines);
    resolved.lines=lines;
    resolved.costTotalCents=totals.costTotalCents;
    resolved.priceTotalCents=totals.priceTotalCents;
   }
   const changed=await model(tx,key).updateMany({where:{id,orgId:a.orgId,version:old.version},data:{...resolved,version:{increment:1}}});
   if(changed.count!==1)throw new ConflictException('Record changed. Refresh and try again.');
   await this.audit(tx,a,key,id,'UPDATE',{fields:Object.keys(data)});return this.one(tx,key,a,id);
  });
 }
 async transition(key:ResourceKey,a:Actor,id:string,body:unknown){
  const p=z.object({status:z.string().max(40),version,note:z.string().trim().max(1000).optional(),receivedQty:z.number().min(0).max(1e7).optional(),supervisorSignature:z.string().trim().max(240).optional()}).strict().parse(body);
  return this.db.$transaction(async tx=>{
   const old=await this.one(tx,key,a,id);
   if(old.version!==p.version)throw new ConflictException('Record changed. Refresh and try again.');
   if(!mayTransition(key,old.status,p.status,a.role)){
    if(a.role==='WORKER')throw denied();
    throw new ConflictException('This status change is not available.');
   }
   const noteErr=requireReturnNote(p.status,p.note);if(noteErr)throw new BadRequestException(noteErr);
   if(key==='change-orders'){
    const reasonErr=requireRejectOrVoidNote(p.status,p.note);if(reasonErr)throw new BadRequestException(reasonErr);
   }
   if(key==='daily-logs'){
    const reopenErr=requireReopenNote(String(old.status),p.status,p.note);if(reopenErr)throw new BadRequestException(reopenErr);
    const sig=p.supervisorSignature??old.supervisorSignature;
    const closeErr=requireCloseSignature(p.status,sig);if(closeErr)throw new BadRequestException(closeErr);
   }
   const preserved=nextDecisionNote(old.decisionNote,p.note,p.status);
   const update:Record<string,any>={status:p.status,version:{increment:1}};
   if(preserved!==undefined)update.decisionNote=preserved;
   if(p.status==='APPROVED'){
    if(a.workerId&&old.workerId===a.workerId)throw denied();
    update.approvedAt=new Date();update.approvedBy=a.id;
   }
   if(key==='change-orders'&&(p.status==='APPROVED'||(p.status==='VOID'&&String(old.status)==='APPROVED'))){
    const project=await tx.project.findUnique({where:{id_orgId:{id:String(old.projectId),orgId:a.orgId}},select:{contractValue:true}});
    if(!project)throw new NotFoundException('Project not found.');
    const otherApproved=await this.approvedChangeOrderCents(tx,a.orgId,String(old.projectId),id);
    const thisAmount=Number(old.priceTotalCents??0);
    const fromCents=revisedContractCents(Number(project.contractValue),otherApproved+(String(old.status)==='APPROVED'?thisAmount:0));
    const toCents=p.status==='APPROVED'
     ?revisedContractCents(Number(project.contractValue),otherApproved+thisAmount)
     :revisedContractCents(Number(project.contractValue),otherApproved);
    await this.writeContractHistory(tx,a,String(old.projectId),id,p.status==='APPROVED'?'APPROVE_CO':'VOID_CO',fromCents,toCents,typeof p.note==='string'?p.note.trim():null);
   }
   if(key==='safety'&&p.status==='SUBMITTED'){
    if(!old.acknowledged||!old.inspection||!old.hazards?.trim()||!old.controls?.trim())throw new BadRequestException('Complete hazards, controls, inspections and acknowledgement before signing.');
    if(a.role==='WORKER'&&a.workerId!==old.workerId)throw denied();
    update.signedAt=new Date();
   }
   if(key==='daily-logs'&&p.status==='CLOSED'){
    if(a.role==='WORKER')throw denied();
    update.supervisorSignature=String(p.supervisorSignature??old.supervisorSignature).trim();
    update.closedAt=new Date();update.closedBy=a.id;
   }
   if(key==='daily-logs'&&old.status==='CLOSED'&&p.status==='DRAFT'){
    if(a.role==='WORKER')throw denied();
    update.closedAt=null;update.closedBy=null;update.supervisorSignature=null;
   }
   if(key==='purchase-orders'&&['PART_RECEIVED','RECEIVED'].includes(p.status)){
    if(p.receivedQty===undefined||p.receivedQty<=n(old.receivedQty)||p.receivedQty>n(old.quantity))throw new BadRequestException('Enter a valid cumulative received quantity.');
    if((p.status==='RECEIVED')!==(p.receivedQty===n(old.quantity)))throw new BadRequestException('Receiving status must match the ordered quantity.');
    update.receivedQty=p.receivedQty;
   }
   if(key==='tasks'&&p.status==='COMPLETE'&&n(old.targetQty)>0&&n(old.completedQty)<n(old.targetQty))throw new BadRequestException('Record the completed target quantity before closing.');
   const changed=await model(tx,key).updateMany({where:{id,orgId:a.orgId,version:old.version},data:update});
   if(changed.count!==1)throw new ConflictException('Record changed. Refresh and try again.');
   const note=typeof p.note==='string'?p.note.trim():'';
   const action=key==='daily-logs'&&old.status==='CLOSED'&&p.status==='DRAFT'?'REOPEN':'TRANSITION';
   await this.audit(tx,a,key,id,action,{from:old.status,to:p.status,note});
   await this.workflowEvent(tx,a,key,id,action,String(old.status),p.status,note||null);
   return this.one(tx,key,a,id);
  });
 }
 async batchTransition(key:ResourceKey,a:Actor,body:unknown){
  if(a.role==='WORKER')throw denied();
  const parsed=z.object({items:z.array(z.object({id:z.string().min(1).max(100),version,status:z.string().max(40),note:z.string().trim().max(1000).optional(),receivedQty:z.number().min(0).max(1e7).optional(),supervisorSignature:z.string().trim().max(240).optional()}).strict()).min(1).max(50)}).strict().parse(body);
  const results=[];
  for(const item of parsed.items as BatchItemInput[]){
   try{
    const row=await this.transition(key,a,item.id,{status:item.status,version:item.version,note:item.note,receivedQty:item.receivedQty,supervisorSignature:(item as any).supervisorSignature});
    results.push({id:item.id,ok:true,from:undefined,to:row.status});
   }catch(e){
    const msg=e instanceof HttpException?((typeof e.getResponse()==='string'?e.getResponse():(e.getResponse() as any)?.message)||e.message):e instanceof Error?e.message:'Failed';
    results.push({id:item.id,ok:false,error:Array.isArray(msg)?msg.join('; '):String(msg)});
   }
  }
  return summarizeBatch(results);
 }
 async refreshLabour(a:Actor,id:string){
  return this.db.$transaction(async tx=>{
   const old=await this.one(tx,'daily-logs',a,id);
   if(!['DRAFT','RETURNED'].includes(String(old.status)))throw new ConflictException('Only draft or returned daily logs can refresh labour.');
   const labourSnapshot=await this.pullLabour(tx,a.orgId,String(old.projectId),String(old.workDate));
   const changed=await tx.dailyLog.updateMany({where:{id,orgId:a.orgId,version:old.version},data:{labourSnapshot:labourSnapshot as Prisma.InputJsonValue,version:{increment:1}}});
   if(changed.count!==1)throw new ConflictException('Record changed. Refresh and try again.');
   await this.audit(tx,a,'daily-logs',id,'REFRESH_LABOUR');
   return this.one(tx,'daily-logs',a,id);
  });
 }
 async weatherPreview(a:Actor,projectId:string){
  if(a.role==='WORKER'){
   const ids=await this.projectIds(this.db,a);
   if(!ids.includes(projectId))throw denied();
  }
  const project=await this.db.project.findFirst({where:{id:projectId,orgId:a.orgId},select:{city:true,province:true,name:true}});
  if(!project)throw new NotFoundException('Project not found.');
  return fetchOpenMeteoWeather(project.city,project.province);
 }
 async pdf(a:Actor,id:string,res:Response,localeQuery?:string){
  const locale=actorLocale(a,localeQuery);
  const row=await this.one(this.db,'daily-logs',a,id);
  const project=await this.db.project.findUnique({where:{id_orgId:{id:String(row.projectId),orgId:a.orgId}},select:{name:true,code:true}});
  const location=row.locationId?await this.db.location.findUnique({where:{id_orgId:{id:String(row.locationId),orgId:a.orgId}},select:{name:true}}):null;
  const author=await this.db.user.findUnique({where:{id:String(row.createdBy)},select:{name:true,email:true}});
  const labour=Array.isArray(row.labourSnapshot)?row.labourSnapshot as LabourEntry[]:[];
  const photos=Array.isArray(row.photos)?row.photos as {caption?:string;fileName?:string}[]:[];
  const pdf=await buildDailyLogPdf({
   id:row.id,
   workDate:String(row.workDate),
   projectName:project?.name??'Project',
   projectCode:project?.code??'',
   locationName:location?.name,
   status:translate(locale,'status.'+String(row.status))==='status.'+String(row.status)?String(row.status):translate(locale,'status.'+String(row.status)),
   weatherSource:(()=>{const raw=String(row.weatherSource??'NONE');const key='status.'+raw;const tr=translate(locale,key);return tr===key?raw:tr;})(),
   weatherSummary:row.weatherSummary,
   weatherTempC:row.weatherTempC==null?null:Number(row.weatherTempC),
   weatherNotes:row.weatherNotes,
   labour:labour.map(e=>({...e,status:translate(locale,'status.'+e.status)==='status.'+e.status?e.status:translate(locale,'status.'+e.status),payMode:e.payMode})),
   labourNotes:row.labourNotes,
   activities:row.activities,
   equipmentReceived:row.equipmentReceived,
   materialsReceived:row.materialsReceived,
   occurrences:row.occurrences,
   occurrenceCategory:row.occurrenceCategory==null?null:String(row.occurrenceCategory),
   occurrenceImpact:row.occurrenceImpact==null?null:String(row.occurrenceImpact),
   visitors:row.visitors,
   photos,
   supervisorSignature:row.supervisorSignature,
   closedAt:row.closedAt?new Date(row.closedAt).toISOString():null,
   authorName:author?.name??author?.email??null,
   labels:dailyLogPdfLabels(locale),
  });
  await this.db.auditLog.create({data:{orgId:a.orgId,actorId:a.id,resource:'daily-logs',recordId:id,action:'EXPORT_PDF'}});
  res.setHeader('Content-Type','application/pdf');
  res.setHeader('Content-Disposition',`attachment; filename="daily-log-${row.workDate}.pdf"`);
  res.send(pdf);
 }
 async attachPhoto(a:Actor,id:string,body:unknown){
  const p=z.object({fileName:z.string().min(1).max(180),mimeType:z.enum(['image/jpeg','image/png','image/webp']),base64:z.string().max(7_000_000),version,caption:z.string().trim().max(240).optional()}).strict().parse(body);
  const bytes=Buffer.from(p.base64,'base64');
  const valid=p.mimeType==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):p.mimeType==='image/jpeg'?bytes[0]===255&&bytes[1]===216:bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
  if(!valid||bytes.length>5*1024*1024)throw new BadRequestException('Choose a valid JPEG, PNG or WebP file, up to 5 MB.');
  return this.db.$transaction(async tx=>{
   const old=await this.one(tx,'daily-logs',a,id);
   if(old.version!==p.version)throw new ConflictException('Record changed.');
   if(!['DRAFT','RETURNED'].includes(String(old.status)))throw new ConflictException('Photos can only be added to draft or returned daily logs.');
   const caption=p.caption??old.photoCaption??'';
   const doc=await tx.document.create({
    data:{orgId:a.orgId,createdBy:a.id,projectId:String(old.projectId),workerId:old.workerId??a.workerId??null,name:'Daily log photo '+old.workDate+(caption?': '+caption:''),kind:'Photo',fileName:p.fileName.replace(/[^\w. -]/g,'_'),mimeType:p.mimeType,attachment:new Uint8Array(bytes),notes:caption||null},
    select:{id:true,fileName:true},
   });
   const photos=[...(Array.isArray(old.photos)?old.photos as object[]:[]),{documentId:doc.id,fileName:doc.fileName,caption}];
   const changed=await tx.dailyLog.updateMany({where:{id,orgId:a.orgId,version:old.version},data:{photos:photos as Prisma.InputJsonValue,photoCaption:caption||null,version:{increment:1}}});
   if(changed.count!==1)throw new ConflictException('Record changed.');
   await this.audit(tx,a,'daily-logs',id,'PHOTO',{documentId:doc.id});
   return this.one(tx,'daily-logs',a,id);
  });
 }
 async changeOrderPdf(a:Actor,id:string,res:Response,localeQuery?:string){
  const locale=actorLocale(a,localeQuery);
  const row=await this.one(this.db,'change-orders',a,id);
  const project=await this.db.project.findUnique({where:{id_orgId:{id:String(row.projectId),orgId:a.orgId}},select:{name:true,code:true}});
  const author=await this.db.user.findUnique({where:{id:String(row.createdBy)},select:{name:true,email:true}});
  const lines=Array.isArray(row.lines)?row.lines as ChangeOrderLine[]:[];
  const coNum=formatCoNumber(Number(row.coNumber));
  const pdf=await buildChangeOrderPdf({
   number:Number(row.coNumber??0),
   title:String(row.title),
   description:row.description,
   projectName:project?.name??'Project',
   projectCode:project?.code??'',
   status:translate(locale,'status.'+String(row.status))==='status.'+String(row.status)?String(row.status):translate(locale,'status.'+String(row.status)),
   scheduleImpactDays:Number(row.scheduleImpactDays??0),
   lines:lines.map(l=>{
    const unitRaw=String(l.unit||'each');
    const unitKey='unit.'+unitRaw;
    const unitTranslated=translate(locale,unitKey);
    return {...l,unit:unitTranslated===unitKey?unitRaw:unitTranslated};
   }),
   costTotalCents:Number(row.costTotalCents??0),
   priceTotalCents:Number(row.priceTotalCents??0),
   authorName:author?.name??author?.email??null,
   decisionNote:row.decisionNote,
   labels:changeOrderPdfLabels(locale,coNum,Number(row.scheduleImpactDays??0)),
  });
  await this.db.auditLog.create({data:{orgId:a.orgId,actorId:a.id,resource:'change-orders',recordId:id,action:'EXPORT_PDF'}});
  res.setHeader('Content-Type','application/pdf');
  res.setHeader('Content-Disposition',`attachment; filename="${coNum}.pdf"`);
  res.send(pdf);
 }
 async attachChangeOrderFile(a:Actor,id:string,body:unknown){
  const p=z.object({fileName:z.string().min(1).max(180),mimeType:z.enum(['image/jpeg','image/png','image/webp','application/pdf']),base64:z.string().max(7_000_000),version,caption:z.string().trim().max(240).optional()}).strict().parse(body);
  const bytes=Buffer.from(p.base64,'base64');
  const valid=p.mimeType==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':p.mimeType==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):p.mimeType==='image/jpeg'?bytes[0]===255&&bytes[1]===216:bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
  if(!valid||bytes.length>5*1024*1024)throw new BadRequestException('Choose a valid PDF, JPEG, PNG or WebP file, up to 5 MB.');
  return this.db.$transaction(async tx=>{
   const old=await this.one(tx,'change-orders',a,id);
   if(old.version!==p.version)throw new ConflictException('Record changed.');
   if(String(old.status)!=='DRAFT')throw new ConflictException('Attachments can only be added to draft change orders.');
   const caption=p.caption??'';
   const doc=await tx.document.create({
    data:{orgId:a.orgId,createdBy:a.id,projectId:String(old.projectId),name:'Change order '+formatCoNumber(Number(old.coNumber))+(caption?': '+caption:''),kind:p.mimeType==='application/pdf'?'Report':'Photo',fileName:p.fileName.replace(/[^\w. -]/g,'_'),mimeType:p.mimeType,attachment:new Uint8Array(bytes),notes:caption||null},
    select:{id:true,fileName:true},
   });
   const attachments=[...(Array.isArray(old.attachments)?old.attachments as object[]:[]),{documentId:doc.id,fileName:doc.fileName,caption,mimeType:p.mimeType}];
   const changed=await tx.changeOrder.updateMany({where:{id,orgId:a.orgId,version:old.version},data:{attachments:attachments as Prisma.InputJsonValue,version:{increment:1}}});
   if(changed.count!==1)throw new ConflictException('Record changed.');
   await this.audit(tx,a,'change-orders',id,'ATTACHMENT',{documentId:doc.id});
   return this.one(tx,'change-orders',a,id);
  });
 }
 async projectContract(a:Actor,projectId:string){
  if(a.role==='WORKER')throw denied();
  const project=await this.db.project.findFirst({where:{id:projectId,orgId:a.orgId},select:{id:true,name:true,code:true,contractValue:true}});
  if(!project)throw new NotFoundException('Project not found.');
  const approved=await this.db.changeOrder.findMany({where:{orgId:a.orgId,projectId,status:'APPROVED'},select:{id:true,coNumber:true,title:true,priceTotalCents:true,scheduleImpactDays:true,approvedAt:true},orderBy:{coNumber:'asc'}});
  const approvedCents=approved.reduce((n,r)=>n+Number(r.priceTotalCents??0),0);
  const originalCents=dollarsToCents(Number(project.contractValue));
  const history=await this.db.projectContractValueHistory.findMany({where:{orgId:a.orgId,projectId},orderBy:{createdAt:'asc'},take:200});
  return {
   projectId:project.id,
   projectName:project.name,
   projectCode:project.code,
   originalContractValue:Number(project.contractValue),
   originalCents,
   approvedChangeOrdersCents:approvedCents,
   revisedCents:originalCents+approvedCents,
   revisedContractValue:(originalCents+approvedCents)/100,
   approvedChangeOrders:approved.map(r=>({...r,coLabel:formatCoNumber(r.coNumber),priceTotalCents:Number(r.priceTotalCents)})),
   history:history.map(h=>({...h,fromCents:Number(h.fromCents),toCents:Number(h.toCents),coLabel:h.changeOrderId?undefined:undefined})),
  };
 }
 async jobCosting(a:Actor,projectId:string){
  if(a.role==='WORKER')throw denied();
  const project=await this.db.project.findFirst({where:{id:projectId,orgId:a.orgId},select:{id:true,name:true,code:true,startDate:true,endDate:true}});
  if(!project)throw new NotFoundException('Project not found.');
  const asOfDate=new Date().toISOString().slice(0,10);
  const [codes,timesheets,usages,orders,changeOrders]=await Promise.all([
   this.db.costCode.findMany({where:{orgId:a.orgId,projectId},orderBy:{code:'asc'}}),
   this.db.timesheet.findMany({where:{orgId:a.orgId,projectId,status:'APPROVED'},select:{costCodeId:true,amountCents:true,payMode:true,hours:true,quantity:true,rate:true}}),
   this.db.materialUsage.findMany({where:{orgId:a.orgId,projectId},select:{costCodeId:true,amountCents:true}}),
   this.db.purchaseOrder.findMany({where:{orgId:a.orgId,projectId,status:{in:['APPROVED','ORDERED','PART_RECEIVED','RECEIVED']}},select:{costCodeId:true,quantity:true,receivedQty:true,unitCost:true,status:true,amountCents:true}}),
   this.db.changeOrder.findMany({where:{orgId:a.orgId,projectId,status:'APPROVED'},select:{lines:true,costTotalCents:true}}),
  ]);
  const bucket=new Map<string|null,JobCostRowInput>();
  const ensure=(id:string|null,meta?:{code:string;description:string;category:CostCategory|'UNALLOCATED';budgetedCents:number})=>{
   if(!bucket.has(id))bucket.set(id,{
    costCodeId:id,
    code:meta?.code??'UNALLOCATED',
    description:meta?.description??'Costs not linked to a cost code',
    category:meta?.category??'UNALLOCATED',
    budgetedCents:meta?.budgetedCents??0,
    coImpactCents:0,
    actualCents:0,
    committedCents:0,
   });
   return bucket.get(id)!;
  };
  for(const c of codes){
   ensure(c.id,{code:c.code,description:c.description,category:c.category as CostCategory,budgetedCents:Number(c.budgetedCents??0)});
  }
  for(const t of timesheets){
   const row=ensure(t.costCodeId??null);
   // Actual labour: use stored amountCents (already half-up from hours×rate or qty×rate).
   row.actualCents+=Number(t.amountCents??0);
  }
  for(const u of usages){
   const row=ensure(u.costCodeId??null);
   row.actualCents+=Number(u.amountCents??0);
  }
  for(const o of orders){
   const row=ensure(o.costCodeId??null);
   row.actualCents+=receivedPoCents(Number(o.receivedQty),Number(o.unitCost));
   if(['APPROVED','ORDERED','PART_RECEIVED'].includes(String(o.status))){
    row.committedCents+=committedPoCents(Number(o.quantity),Number(o.receivedQty),Number(o.unitCost));
   }
  }
  for(const co of changeOrders){
   const lines=Array.isArray(co.lines)?co.lines as ChangeOrderLine[]:[];
   let attributed=0;
   for(const line of lines){
    const id=line.costCodeId??null;
    const impact=Number(line.costCents??0);
    ensure(id).coImpactCents+=impact;
    attributed+=impact;
   }
   const leftover=Number(co.costTotalCents??0)-attributed;
   if(leftover!==0)ensure(null).coImpactCents+=leftover;
  }
  // Drop empty unallocated bucket when unused.
  if(bucket.has(null)){
   const u=bucket.get(null)!;
   if(u.budgetedCents===0&&u.coImpactCents===0&&u.actualCents===0&&u.committedCents===0)bucket.delete(null);
  }
  const rows=[...bucket.values()].sort((a,b)=>{
   if(a.costCodeId==null)return 1;
   if(b.costCodeId==null)return -1;
   return a.code.localeCompare(b.code);
  });
  return buildJobCostPanel({
   projectId:project.id,
   projectName:project.name,
   projectCode:project.code,
   startDate:project.startDate,
   endDate:project.endDate,
   asOfDate,
   rows,
  });
 }
 async jobCostingCsv(a:Actor,projectId:string,res:Response,localeQuery?:string){
  const locale=actorLocale(a,localeQuery);
  const panel=await this.jobCosting(a,projectId);
  await this.db.auditLog.create({data:{orgId:a.orgId,actorId:a.id,resource:'job-costing',recordId:projectId,action:'EXPORT_CSV'}});
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.attachment('job-costing-'+panel.projectCode+'.csv');
  res.send(jobCostPanelToCsv(panel,jobCostCsvHeaders(locale)));
 }
 async upload(a:Actor,id:string,body:unknown){
  const p=z.object({fileName:z.string().min(1).max(180),mimeType:z.enum(['image/jpeg','image/png','image/webp','application/pdf']),base64:z.string().max(7_000_000),version}).strict().parse(body);
  const bytes=Buffer.from(p.base64,'base64');
  const valid=p.mimeType==='application/pdf'?bytes.subarray(0,5).toString()==='%PDF-':p.mimeType==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):p.mimeType==='image/jpeg'?bytes[0]===255&&bytes[1]===216:bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
  if(!valid||bytes.length>5*1024*1024)throw new BadRequestException('Choose a valid PDF, JPEG, PNG or WebP file, up to 5 MB.');
  return this.db.$transaction(async tx=>{
   const old=await this.one(tx,'documents',a,id);
   if(old.version!==p.version)throw new ConflictException('Record changed.');
   const changed=await tx.document.updateMany({where:{id,orgId:a.orgId,version:old.version},data:{fileName:p.fileName.replace(/[^\w. -]/g,'_'),mimeType:p.mimeType,attachment:new Uint8Array(bytes),version:{increment:1}}});
   if(changed.count!==1)throw new ConflictException('Record changed.');
   await this.audit(tx,a,'documents',id,'UPLOAD');return this.one(tx,'documents',a,id);
  });
 }
 async download(a:Actor,id:string,res:Response){
  await this.one(this.db,'documents',a,id);
  const row=await this.db.document.findUnique({where:{id_orgId:{id,orgId:a.orgId}},select:{fileName:true,mimeType:true,attachment:true}});
  if(!row?.attachment)throw new NotFoundException('Attachment not found.');
  res.setHeader('Content-Type','application/octet-stream');res.attachment(row.fileName||'attachment');res.send(Buffer.from(row.attachment));
 }
 /**
  * Delete a cost code only when unused: no timesheets, material usage, POs,
  * change-order lines, and no budgeted amount. Otherwise 409 → inactivate.
  */
 async remove(key:ResourceKey,a:Actor,id:string){
  if(key!=='cost-codes')throw new NotFoundException('Cannot DELETE.');
  if(a.role==='WORKER')throw denied();
  return this.db.$transaction(async tx=>{
   const row=await this.one(tx,key,a,id);
   const budgeted=Number(row.budgetedCents??0);
   const [ts,po,usage,cos]=await Promise.all([
    tx.timesheet.count({where:{orgId:a.orgId,costCodeId:id}}),
    tx.purchaseOrder.count({where:{orgId:a.orgId,costCodeId:id}}),
    tx.materialUsage.count({where:{orgId:a.orgId,costCodeId:id}}),
    tx.changeOrder.findMany({where:{orgId:a.orgId,projectId:String(row.projectId)},select:{lines:true}}),
   ]);
   const coLines=cos.some(co=>{
    const lines=Array.isArray(co.lines)?co.lines as {costCodeId?:string|null}[]:[];
    return lines.some(l=>l&&l.costCodeId===id);
   });
   if(costCodeDeleteBlocked({budgetedCents:budgeted,timesheets:ts,purchaseOrders:po,materialUsage:usage,changeOrderLines:coLines})){
    throw new ConflictException('Cost code is in use (budget, timesheets, purchase orders, material usage or change-order lines). Set status to INACTIVE instead of deleting.');
   }
   const removed=await tx.costCode.deleteMany({where:{id,orgId:a.orgId}});
   if(!removed.count)throw new NotFoundException('Cost code not found.');
   await this.audit(tx,a,key,id,'DELETE',{code:row.code,projectId:row.projectId});
   return {ok:true,id};
  });
 }
}
function keyOf(key:string){if(!isResource(key))throw new NotFoundException('Resource not found.');return key;}
@Controller('records') @UseGuards(SessionGuard)
export class RecordController{
 constructor(@Inject(RecordService)private service:RecordService){}
 @Get('daily-logs/weather') weather(@Req()r:AuthedRequest,@Query('projectId')projectId:string){
  if(!projectId)throw new BadRequestException('projectId is required.');
  return this.service.weatherPreview(r.actor,projectId);
 }
 @Get('projects/:id/contract') projectContract(@Req()r:AuthedRequest,@Param('id')id:string){return this.service.projectContract(r.actor,id);}
 @Get('projects/:id/job-costing.csv') jobCostingCsv(@Req()r:AuthedRequest,@Param('id')id:string,@Query('locale')locale:string|undefined,@Res()res:Response){return this.service.jobCostingCsv(r.actor,id,res,locale);}
 @Get('projects/:id/job-costing') jobCosting(@Req()r:AuthedRequest,@Param('id')id:string){return this.service.jobCosting(r.actor,id);}
 @Get(':resource') list(@Req()r:AuthedRequest,@Param('resource')k:string,@Query('offset')offset='0',@Query('limit')limit='100'){
  return this.service.list(keyOf(k),r.actor,z.coerce.number().int().min(0).max(100000).parse(offset),z.coerce.number().int().min(1).max(200).parse(limit));
 }
 @Get(':resource/options') options(@Req()r:AuthedRequest,@Param('resource')k:string){return this.service.formOptions(keyOf(k),r.actor);}
 @Get(':resource/:id/history') history(@Req()r:AuthedRequest,@Param('resource')k:string,@Param('id')id:string){return this.service.history(keyOf(k),r.actor,id);}
 @Get('daily-logs/:id/pdf') pdf(@Req()r:AuthedRequest,@Param('id')id:string,@Query('locale')locale:string|undefined,@Res()res:Response){return this.service.pdf(r.actor,id,res,locale);}
 @Get('change-orders/:id/pdf') changeOrderPdf(@Req()r:AuthedRequest,@Param('id')id:string,@Query('locale')locale:string|undefined,@Res()res:Response){return this.service.changeOrderPdf(r.actor,id,res,locale);}
 @Get(':resource/:id') one(@Req()r:AuthedRequest,@Param('resource')k:string,@Param('id')id:string){return this.service.get(keyOf(k),r.actor,id);}
 @Post(':resource') async create(@Req()r:AuthedRequest,@Param('resource')k:string,@Body()body:unknown){
  const key=keyOf(k);this.service.assertCreateInput(key,r.actor,body);
  return this.service.withIdempotency(r,'POST','/records/'+k,async()=>this.service.create(key,r.actor,body));
 }
 @Patch(':resource/:id') async update(@Req()r:AuthedRequest,@Param('resource')k:string,@Param('id')id:string,@Body()body:unknown){
  const key=keyOf(k);this.service.assertUpdateInput(key,r.actor,body);
  return this.service.withIdempotency(r,'PATCH','/records/'+k+'/'+id,async()=>this.service.update(key,r.actor,id,body));
 }
 @Post(':resource/batch-transition') async batch(@Req()r:AuthedRequest,@Param('resource')k:string,@Body()body:unknown){
  return this.service.batchTransition(keyOf(k),r.actor,body);
 }
 @Post(':resource/:id/transition') async transition(@Req()r:AuthedRequest,@Param('resource')k:string,@Param('id')id:string,@Body()body:unknown){
  const key=keyOf(k);this.service.assertTransitionInput(body);
  return this.service.withIdempotency(r,'POST','/records/'+k+'/'+id+'/transition',async()=>this.service.transition(key,r.actor,id,body));
 }
 @Post('daily-logs/:id/refresh-labour') refreshLabour(@Req()r:AuthedRequest,@Param('id')id:string){return this.service.refreshLabour(r.actor,id);}
 @Post('daily-logs/:id/photo') async photo(@Req()r:AuthedRequest,@Param('id')id:string,@Body()body:unknown){
  return this.service.withIdempotency(r,'POST','/records/daily-logs/'+id+'/photo',async()=>this.service.attachPhoto(r.actor,id,body));
 }
 @Post('change-orders/:id/attachment') async changeOrderAttachment(@Req()r:AuthedRequest,@Param('id')id:string,@Body()body:unknown){
  return this.service.withIdempotency(r,'POST','/records/change-orders/'+id+'/attachment',async()=>this.service.attachChangeOrderFile(r.actor,id,body));
 }
 @Post('documents/:id/attachment') upload(@Req()r:AuthedRequest,@Param('id')id:string,@Body()body:unknown){return this.service.upload(r.actor,id,body);}
 @Get('documents/:id/attachment') download(@Req()r:AuthedRequest,@Param('id')id:string,@Res()res:Response){return this.service.download(r.actor,id,res);}
 @Delete(':resource/:id') remove(@Req()r:AuthedRequest,@Param('resource')k:string,@Param('id')id:string){
  return this.service.remove(keyOf(k),r.actor,id);
 }
}
