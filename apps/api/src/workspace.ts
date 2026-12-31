import {BadRequestException,Body,Controller,Get,Inject,Param,Patch,Post,Query,Req,Res,UseGuards} from '@nestjs/common';
import {z} from 'zod';
import type {Response} from 'express';
import {dollarsToCents,provinces} from '@fieldspan/domain';
import {ENABLED_LOCALES,isEnabledLocale,normalizeLocale} from '@fieldspan/i18n';
import {Db} from './db';
import {alertFor,committedPoCents,receivedPoCents,type JobCostAlert} from './job-costing';
import {hashPassword,requireAdmin,requireManager,SessionGuard,type AuthedRequest} from './security';
import {actorLocale,payrollCsvHeaders} from './locale';
import {API_ERROR_CODES,bad} from './api-error';
const userSelect={id:true,email:true,name:true,role:true,active:true,workerId:true,createdAt:true,locale:true} as const;
const date=(v:Date)=>v.toISOString().slice(0,10);
const sum=(rows:{amountCents:unknown}[])=>rows.reduce((total,row)=>total+Number(row.amountCents),0);
function csv(value:unknown){let s=String(value??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
@Controller('workspace') @UseGuards(SessionGuard)
export class WorkspaceController{
 constructor(@Inject(Db)private db:Db){}
 @Get('overview')
 async overview(@Req()r:AuthedRequest){
  const a=r.actor;const orgId=a.orgId;
  const worker=a.role==='WORKER';
  const assigned=worker&&a.workerId?await this.db.assignment.findMany({where:{orgId,workerId:a.workerId,status:'ACTIVE'},select:{projectId:true}}):[];
  const projectWhere=worker?{orgId,id:{in:assigned.map(x=>x.projectId)}}:{orgId};
  const ownWhere=worker?{orgId,workerId:a.workerId??'__unassigned__',projectId:{in:assigned.map(x=>x.projectId)}}:{orgId};
  const today=date(new Date());
  const weekStart=new Date();weekStart.setUTCDate(weekStart.getUTCDate()-((weekStart.getUTCDay()+6)%7));
  const since=date(weekStart);
  const [projects,workers,timesheets,tasks,safety,progress,orders,materials,changeOrders]=await Promise.all([
   this.db.project.findMany({where:projectWhere,select:{id:true,name:true,code:true,city:true,province:true,status:true,contractValue:true}}),
   worker?Promise.resolve(a.workerId?1:0):this.db.worker.count({where:{orgId,status:'ACTIVE'}}),
   this.db.timesheet.findMany({where:{...ownWhere,workDate:{gte:since,lte:today}},select:{id:true,workerId:true,projectId:true,workDate:true,hours:true,amountCents:true,status:true,payMode:true}}),
   this.db.task.findMany({where:ownWhere,select:{id:true,name:true,projectId:true,dueDate:true,status:true,priority:true},orderBy:{dueDate:'asc'}}),
   this.db.safetyAssessment.findMany({where:{...ownWhere,workDate:today},select:{status:true,signedAt:true}}),
   worker?Promise.resolve([]):this.db.progressRecord.findMany({where:{orgId},orderBy:[{workDate:'desc'},{createdAt:'desc'}],select:{projectId:true,locationId:true,trade:true,unit:true,targetQty:true,completedQty:true}}),
   worker?Promise.resolve([]):this.db.purchaseOrder.findMany({where:{orgId},select:{projectId:true,status:true,amountCents:true}}),
   worker?Promise.resolve([]):this.db.materialUsage.findMany({where:{orgId},select:{projectId:true,amountCents:true}}),
   worker?Promise.resolve([]):this.db.changeOrder.findMany({where:{orgId},select:{projectId:true,status:true,priceTotalCents:true}}),
  ]);
  const current=progress.filter((p,i)=>progress.findIndex(o=>o.projectId===p.projectId&&o.locationId===p.locationId&&o.trade===p.trade&&o.unit===p.unit)===i);
  const [costCodes,materialByCode,timesheetByCode,ordersByCode,approvedCosFull]=worker?[[],[],[],[],[]]:await Promise.all([
   this.db.costCode.findMany({where:{orgId},select:{id:true,projectId:true,budgetedCents:true}}),
   this.db.materialUsage.findMany({where:{orgId},select:{projectId:true,costCodeId:true,amountCents:true}}),
   this.db.timesheet.findMany({where:{orgId,status:'APPROVED'},select:{projectId:true,costCodeId:true,amountCents:true}}),
   this.db.purchaseOrder.findMany({where:{orgId,status:{in:['APPROVED','ORDERED','PART_RECEIVED','RECEIVED']}},select:{projectId:true,costCodeId:true,quantity:true,receivedQty:true,unitCost:true,amountCents:true,status:true}}),
   this.db.changeOrder.findMany({where:{orgId,status:'APPROVED'},select:{projectId:true,lines:true,costTotalCents:true,priceTotalCents:true}}),
  ]);
  const summary=projects.map(p=>{
   const items=current.filter(x=>x.projectId===p.id&&Number(x.targetQty)>0);
   const percentage=items.length?Math.round(items.reduce((n,x)=>n+Number(x.completedQty)/Number(x.targetQty)*100,0)/items.length):0;
   const approvedCoCents=changeOrders.filter(x=>x.projectId===p.id&&x.status==='APPROVED').reduce((n,x)=>n+Number(x.priceTotalCents??0),0);
   const projectCodes=costCodes.filter(x=>x.projectId===p.id);
   const budgetedCents=projectCodes.reduce((n,x)=>n+Number(x.budgetedCents??0),0);
   const labourCents=sum(timesheets.filter(x=>x.projectId===p.id&&x.status==='APPROVED'));
   const materialCents=sum(materials.filter(x=>x.projectId===p.id));
   const committedCents=sum(orders.filter(x=>x.projectId===p.id&&['APPROVED','ORDERED','PART_RECEIVED','RECEIVED'].includes(x.status)));
   const actualCents=labourCents+materialCents;
   const hasBudget=budgetedCents>0;
   let jobCostAlert:JobCostAlert|'NONE'='NONE';
   if(!worker&&!hasBudget){
    jobCostAlert='NO_BUDGET';
   }else if(!worker&&hasBudget){
    // Per-code alert — same basis-point thresholds as the job costing panel.
    const byCode=new Map<string,{budgeted:number;co:number;actual:number;committed:number}>();
    for(const c of projectCodes)byCode.set(c.id,{budgeted:Number(c.budgetedCents??0),co:0,actual:0,committed:0});
    const bump=(id:string|null|undefined,field:'actual'|'committed'|'co',n:number)=>{
     if(!id||!byCode.has(id))return;
     byCode.get(id)![field]+=n;
    };
    for(const t of timesheetByCode.filter(x=>x.projectId===p.id))bump(t.costCodeId,'actual',Number(t.amountCents??0));
    for(const m of materialByCode.filter(x=>x.projectId===p.id))bump(m.costCodeId,'actual',Number(m.amountCents??0));
    for(const o of ordersByCode.filter(x=>x.projectId===p.id)){
     bump(o.costCodeId,'actual',receivedPoCents(Number(o.receivedQty),Number(o.unitCost)));
     if(['APPROVED','ORDERED','PART_RECEIVED'].includes(String(o.status))){
      bump(o.costCodeId,'committed',committedPoCents(Number(o.quantity),Number(o.receivedQty),Number(o.unitCost)));
     }
    }
    for(const co of approvedCosFull.filter(x=>x.projectId===p.id)){
     const lines=Array.isArray(co.lines)?co.lines as {costCodeId?:string|null;costCents?:number}[]:[];
     for(const line of lines)bump(line.costCodeId,'co',Number(line.costCents??0));
    }
    let worst:JobCostAlert='OK';
    for(const row of byCode.values()){
     const a=alertFor(row.actual,row.committed,row.budgeted+row.co);
     if(a==='OVER')worst='OVER';
     else if(worst!=='OVER'&&a==='WARN')worst='WARN';
    }
    const used=actualCents+committedCents;
    const revisedTotal=budgetedCents+approvedCosFull.filter(x=>x.projectId===p.id).reduce((n,x)=>n+Number(x.costTotalCents??0),0);
    const totalAlert=alertFor(used,0,revisedTotal);
    if(worst!=='OVER'&&totalAlert==='OVER')worst='OVER';
    else if(worst==='OK'&&totalAlert==='WARN')worst='WARN';
    jobCostAlert=worst;
   }
   return {...p,contractValue:worker?undefined:p.contractValue,revisedContractCents:worker?undefined:dollarsToCents(Number(p.contractValue))+approvedCoCents,percentage,hasProgress:items.length>0,labourCents,materialCents,committedCents,budgetedCents:worker?undefined:budgetedCents,actualCents:worker?undefined:actualCents,jobCostAlert:worker?undefined:jobCostAlert,hasBudget:worker?undefined:hasBudget};
  });
  const approved=timesheets.filter(x=>x.status==='APPROVED');
  const activeTasks=tasks.filter(x=>['OPEN','IN_PROGRESS'].includes(x.status));
  const daily=Array.from({length:7},(_,i)=>{const d=new Date(weekStart);d.setUTCDate(d.getUTCDate()+i);const day=date(d);return {day,cents:sum(approved.filter(x=>x.workDate===day))};});
  const changeOrdersPending=changeOrders.filter(t=>t.status==='SUBMITTED').length;
  const changeOrdersApprovedCents=changeOrders.filter(t=>t.status==='APPROVED').reduce((n,x)=>n+Number(x.priceTotalCents??0),0);
  const jobCostOverruns=summary.filter(p=>p.jobCostAlert==='OVER'||p.jobCostAlert==='WARN').length; // NO_BUDGET excluded
  const portfolioBudgetedCents=summary.reduce((n,p)=>n+Number(p.budgetedCents??0),0);
  const portfolioActualCents=summary.reduce((n,p)=>n+Number(p.actualCents??0),0);
  return {today,since,worker,projectCount:projects.filter(x=>x.status==='ACTIVE').length,workers,approvedCents:sum(approved),hours:timesheets.reduce((v,t)=>v+Number(t.hours),0),pending:timesheets.filter(t=>t.status==='SUBMITTED').length,ordersPending:orders.filter(t=>t.status==='SUBMITTED').length,changeOrdersPending,changeOrdersApprovedCents,jobCostOverruns,portfolioBudgetedCents,portfolioActualCents,safetySigned:safety.filter(s=>s.signedAt).length,openTasks:activeTasks.length,overdue:activeTasks.filter(t=>t.dueDate<today).length,projects:summary,tasks:activeTasks.slice(0,8),daily};
 }
 @Get('settings')
 settings(@Req()r:AuthedRequest){return r.actor.organisation;}
 @Patch('settings')
 async settingsUpdate(@Req()r:AuthedRequest,@Body()body:unknown){
  requireAdmin(r.actor);
  const raw=z.object({name:z.string().trim().min(2).max(120),province:z.enum(provinces as [string,...string[]]),timezone:z.enum(['America/Toronto','America/Vancouver','America/Edmonton','America/Winnipeg','America/Regina','America/Halifax','America/St_Johns','America/Moncton','America/Whitehorse','America/Yellowknife','America/Iqaluit']),language:z.string().trim().max(16).optional()}).strict().parse(body);
  // Org language lists follow ENABLED_LOCALES (legacy en-CA → en). Disabled values (fr-CA) are rejected on write.
  let language=raw.language;
  if(language!=null){
    const normalized=normalizeLocale(language)??(language==='en-CA'?'en':null);
    if(!normalized||!isEnabledLocale(normalized)||!ENABLED_LOCALES.includes(normalized))throw bad(API_ERROR_CODES.VALIDATION_ERROR,'Unsupported locale.');
    language=normalized;
  }
  const p={...raw,language};
  const [org]=await this.db.$transaction([this.db.organisation.update({where:{id:r.actor.orgId},data:p,select:{name:true,province:true,timezone:true,currency:true,language:true}}),this.db.auditLog.create({data:{orgId:r.actor.orgId,actorId:r.actor.id,action:'UPDATE',resource:'organisation',recordId:r.actor.orgId}})]);
  return org;
 }
 @Get('users') users(@Req()r:AuthedRequest){requireAdmin(r.actor);return this.db.user.findMany({where:{orgId:r.actor.orgId},select:userSelect,orderBy:{name:'asc'}});}
 @Post('users')
 async createUser(@Req()r:AuthedRequest,@Body()body:unknown){
  requireAdmin(r.actor);
  const p=z.object({name:z.string().trim().min(2).max(120),email:z.string().email().max(254).transform(v=>v.toLowerCase()),password:z.string().min(12).max(256),role:z.enum(['ADMIN','MANAGER','WORKER']),workerId:z.string().max(100).nullable().optional()}).strict().parse(body);
  if(p.role==='WORKER'&&!p.workerId)throw new BadRequestException('Link a worker profile.');
  const passwordHash=await hashPassword(p.password);
  return this.db.$transaction(async tx=>{
   if(p.workerId&&!await tx.worker.findFirst({where:{id:p.workerId,orgId:r.actor.orgId,status:'ACTIVE'}}))throw new BadRequestException('Worker is invalid.');
   if(p.workerId&&await tx.user.findFirst({where:{orgId:r.actor.orgId,workerId:p.workerId,active:true}}))throw new BadRequestException('Worker already has an active account.');
   const user=await tx.user.create({data:{orgId:r.actor.orgId,name:p.name,email:p.email,passwordHash,role:p.role,workerId:p.workerId??null},select:userSelect});
   await tx.auditLog.create({data:{orgId:r.actor.orgId,actorId:r.actor.id,action:'CREATE',resource:'users',recordId:user.id,detail:{role:p.role}}});return user;
  });
 }
 @Patch('users/:id')
 async accountStatus(@Req()r:AuthedRequest,@Param('id')id:string,@Body()body:unknown){
  requireAdmin(r.actor);if(id===r.actor.id)throw new BadRequestException('You cannot deactivate your own account.');
  const p=z.object({active:z.boolean()}).strict().parse(body);
  return this.db.$transaction(async tx=>{
   const target=await tx.user.findFirst({where:{id,orgId:r.actor.orgId}});if(!target)throw new BadRequestException('User not found.');
   if(p.active&&target.workerId&&await tx.user.findFirst({where:{orgId:r.actor.orgId,workerId:target.workerId,active:true,id:{not:id}}}))throw new BadRequestException('Worker already has an active account.');
   await tx.user.update({where:{id},data:{active:p.active}});
   if(!p.active)await tx.session.updateMany({where:{userId:id},data:{revokedAt:new Date()}});
   await tx.auditLog.create({data:{orgId:r.actor.orgId,actorId:r.actor.id,action:p.active?'ACTIVATE':'DEACTIVATE',resource:'users',recordId:id}});return {ok:true};
  },{isolationLevel:'Serializable'});
 }
 @Get('audit')
 async audit(@Req()r:AuthedRequest){
  requireAdmin(r.actor);
  const rows=await this.db.auditLog.findMany({where:{orgId:r.actor.orgId},orderBy:{createdAt:'desc'},take:200});
  const actorIds=[...new Set(rows.map(x=>x.actorId))];
  const users=await this.db.user.findMany({where:{orgId:r.actor.orgId,id:{in:actorIds}},select:{id:true,name:true,email:true}});
  const byId=Object.fromEntries(users.map(u=>[u.id,u]));
  return rows.map(row=>{
   const detail=(row.detail&&typeof row.detail==='object'?row.detail:{}) as Record<string,unknown>;
   const from=typeof detail.from==='string'?detail.from:null;
   const to=typeof detail.to==='string'?detail.to:null;
   const note=typeof detail.note==='string'?detail.note:'';
   return {...row,actorName:byId[row.actorId]?.name??row.actorId,actorEmail:byId[row.actorId]?.email??null,from,to,note,detail};
  });
 }
 @Get('approvals')
 async approvals(@Req()r:AuthedRequest){
  requireManager(r.actor);
  const orgId=r.actor.orgId;
  const [timesheets,purchaseOrders,safety,dailyLogs,changeOrders]=await Promise.all([
   this.db.timesheet.findMany({where:{orgId,status:'SUBMITTED'},select:{id:true,version:true,workerId:true,projectId:true,workDate:true,payMode:true,hours:true,quantity:true,amountCents:true,status:true,createdAt:true,createdBy:true},orderBy:{createdAt:'asc'},take:200}),
   this.db.purchaseOrder.findMany({where:{orgId,status:'SUBMITTED'},select:{id:true,version:true,poNumber:true,projectId:true,supplierId:true,materialId:true,requiredDate:true,quantity:true,amountCents:true,status:true,createdAt:true,createdBy:true},orderBy:{createdAt:'asc'},take:200}),
   this.db.safetyAssessment.findMany({where:{orgId,status:'SUBMITTED'},select:{id:true,version:true,projectId:true,workerId:true,workDate:true,activity:true,risk:true,status:true,createdAt:true,createdBy:true},orderBy:{createdAt:'asc'},take:200}),
   this.db.dailyLog.findMany({where:{orgId,status:'SUBMITTED'},select:{id:true,version:true,projectId:true,locationId:true,workDate:true,weatherSource:true,weatherSummary:true,status:true,createdAt:true,createdBy:true},orderBy:{createdAt:'asc'},take:200}),
   this.db.changeOrder.findMany({where:{orgId,status:'SUBMITTED'},select:{id:true,version:true,projectId:true,coNumber:true,title:true,priceTotalCents:true,scheduleImpactDays:true,status:true,createdAt:true,createdBy:true},orderBy:{createdAt:'asc'},take:200}),
  ]);
  const authorIds=[...new Set([...timesheets,...purchaseOrders,...safety,...dailyLogs,...changeOrders].map(r=>r.createdBy).filter(Boolean))];
  const authors=authorIds.length?await this.db.user.findMany({where:{id:{in:authorIds}},select:{id:true,name:true,email:true}}):[];
  const byId=new Map(authors.map(u=>[u.id,u.name||u.email||null]));
  const withAuthor=<T extends {createdBy:string}>(rows:T[])=>rows.map(r=>({...r,authorName:byId.get(r.createdBy)??null}));
  return {
   counts:{timesheets:timesheets.length,purchaseOrders:purchaseOrders.length,safety:safety.length,dailyLogs:dailyLogs.length,changeOrders:changeOrders.length},
   timesheets:withAuthor(timesheets),
   purchaseOrders:withAuthor(purchaseOrders),
   safety:withAuthor(safety),
   dailyLogs:withAuthor(dailyLogs),
   changeOrders:withAuthor(changeOrders),
  };
 }

 @Get('timesheet-summary')
 async timesheetSummary(@Req()r:AuthedRequest,@Query('from')from:string,@Query('to')to:string){
  const range=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);range.parse(from);range.parse(to);if(from>to)throw new BadRequestException('Invalid period.');
  const a=r.actor;const own=a.role==='WORKER'?{workerId:a.workerId??'__unassigned__'}:{};
  const rows=await this.db.timesheet.findMany({where:{orgId:a.orgId,...own,workDate:{gte:from,lte:to}},select:{id:true,workDate:true,status:true,payMode:true,hours:true,quantity:true,amountCents:true,worker:{select:{id:true,name:true}},project:{select:{id:true,name:true}}},orderBy:{workDate:'desc'}});
  const grouped=new Map<string,{worker:string;project:string;hours:number;pieceEntries:number;approvedCents:number;pendingCents:number;entries:number}>();
  for(const row of rows){const key=row.worker.id+':'+row.project.id;const entry=grouped.get(key)??{worker:row.worker.name,project:row.project.name,hours:0,pieceEntries:0,approvedCents:0,pendingCents:0,entries:0};entry.entries++;entry.hours+=Number(row.hours);if(row.payMode==='PIECEWORK')entry.pieceEntries++;if(row.status==='APPROVED')entry.approvedCents+=Number(row.amountCents);if(row.status==='SUBMITTED')entry.pendingCents+=Number(row.amountCents);grouped.set(key,entry);}
  return {from,to,rows:[...grouped.values()],totalEntries:rows.length,totalHours:rows.reduce((n,x)=>n+Number(x.hours),0),approvedCents:sum(rows.filter(x=>x.status==='APPROVED')),pendingCents:sum(rows.filter(x=>x.status==='SUBMITTED'))};
 }
 @Get('finance')
 async finance(@Req()r:AuthedRequest,@Query('from')from:string,@Query('to')to:string){
  requireManager(r.actor);const range=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);range.parse(from);range.parse(to);if(from>to)throw new BadRequestException('Invalid period.');
  const orgId=r.actor.orgId;
  const [labour,material,orders]=await Promise.all([
   this.db.timesheet.findMany({where:{orgId,status:'APPROVED',workDate:{gte:from,lte:to}},select:{id:true,workDate:true,payMode:true,worker:{select:{name:true}},project:{select:{name:true}},amountCents:true,hours:true,quantity:true,rate:true}}),
   this.db.materialUsage.findMany({where:{orgId,workDate:{gte:from,lte:to}},select:{project:{select:{name:true}},material:{select:{name:true}},quantity:true,amountCents:true,workDate:true}}),
   this.db.purchaseOrder.findMany({where:{orgId,requiredDate:{gte:from,lte:to},status:{in:['APPROVED','ORDERED','PART_RECEIVED','RECEIVED']}},select:{project:{select:{name:true}},supplier:{select:{name:true}},amountCents:true,status:true,requiredDate:true}})
  ]);
  return {from,to,labourCents:sum(labour),materialCents:sum(material),committedCents:sum(orders),labour,material,orders};
 }
 @Get('payroll.csv')
 async exportPayroll(@Req()r:AuthedRequest,@Query('from')from:string,@Query('to')to:string,@Query('locale')locale:string|undefined,@Res()res:Response){
  const data=await this.finance(r,from,to);
  await this.db.auditLog.create({data:{orgId:r.actor.orgId,actorId:r.actor.id,action:'EXPORT',resource:'payroll',recordId:from+'_'+to}});
  const header=payrollCsvHeaders(actorLocale(r.actor,locale));
  const lines=[header,...data.labour.map(x=>[x.workDate,x.worker.name,x.project.name,x.payMode,x.hours,x.quantity,x.rate,(Number(x.amountCents)/100).toFixed(2)])];
  res.setHeader('Content-Type','text/csv; charset=utf-8');res.attachment('fieldspan-approved-labour.csv');res.send('\uFEFF'+lines.map(l=>l.map(csv).join(',')).join('\r\n'));
 }
}
