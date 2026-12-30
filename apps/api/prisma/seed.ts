import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { calculateCents } from '@fieldspan/domain';
import { hashPassword } from '../src/security';
const db=new PrismaClient();
async function main(){
 const email=process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
 const password=process.env.SEED_ADMIN_PASSWORD;
 if(!email||!password||password.length<12)throw Error('Set SEED_ADMIN_EMAIL and a unique SEED_ADMIN_PASSWORD (12+ characters).');
 if(await db.user.findUnique({where:{email}})){console.log('Admin already exists; no data changed.');return;}
 const demo=process.env.SEED_DEMO==='true';
 const orgName=process.env.SEED_ORG_NAME||(demo?'Harbourline Interiors Ltd.':'My Fieldspan Workspace');
 const adminPasswordHash=await hashPassword(password);
 const workerPassword=process.env.SEED_WORKER_PASSWORD;
 if(workerPassword&&workerPassword.length<12)throw Error('SEED_WORKER_PASSWORD must be at least 12 characters.');
 const workerHash=workerPassword?await hashPassword(workerPassword):null;
 const today=new Date();const d=(offset=0)=>{const x=new Date(today);x.setUTCDate(x.getUTCDate()+offset);return x.toISOString().slice(0,10)};
 await db.$transaction(async tx=>{
  const org=await tx.organisation.create({data:{name:orgName}});
  const admin=await tx.user.create({data:{orgId:org.id,name:'Workspace Admin',email,passwordHash:adminPasswordHash,role:'ADMIN'}});
  const base={orgId:org.id,createdBy:admin.id};
  if(!demo)return;
  const client=await tx.client.create({data:{...base,name:'Alder & Stone Construction',contact:'Daniel Roy',city:'Toronto',province:'Ontario',status:'ACTIVE',email:'daniel@demo.example'}});
  const projects=await Promise.all([
   ['Cedar Quay Residences','CQ-026','Toronto',1280000,'Sarah Chen'],
   ['Maple Junction','MJ-027','Mississauga',860000,'Owen Martin'],
   ['Union Park','UP-028','Ottawa',1420000,'Mia Patel'],
   ['Harbour East','HE-029','Toronto',620000,'Sarah Chen'],
  ].map(x=>tx.project.create({data:{...base,name:String(x[0]),code:String(x[1]),city:String(x[2]),contractValue:Number(x[3]),manager:String(x[4]),clientId:client.id,province:'Ontario',startDate:d(-70),endDate:d(90),units:'Imperial',status:'ACTIVE'}})));
  const project=projects[0];
  const b=await tx.location.create({data:{...base,projectId:project.id,kind:'Building',name:'Tower A',area:0,unit:'sq ft'}});
  const f=await tx.location.create({data:{...base,projectId:project.id,kind:'Floor',name:'Level 12',parentId:b.id,area:18400,unit:'sq ft'}});
  const location=await tx.location.create({data:{...base,projectId:project.id,kind:'Common area',name:'Corridor C-12',parentId:f.id,area:1836,unit:'sq ft'}});
  const alpha=await tx.crew.create({data:{...base,name:'Team Alpha',trade:'Steel framing',status:'ACTIVE'}});
  const bravo=await tx.crew.create({data:{...base,name:'Team Bravo',trade:'Drywall',status:'ACTIVE'}});
  const workers=await Promise.all([
   ['Liam Fraser','Steel framing','HOURLY',35,alpha.id],['Mia Patel','Drywall','HOURLY',38,bravo.id],['Jacob Moreau','Taping','PIECEWORK',0,bravo.id],['Sofia Nguyen','Drywall','PIECEWORK',0,bravo.id],['Ethan Dubois','Steel framing','HOURLY',35,alpha.id],
  ].map((x,i)=>tx.worker.create({data:{...base,name:String(x[0]),email:'worker'+(i+1)+'@demo.example',trade:String(x[1]),payMode:String(x[2]),hourlyRate:Number(x[3]),crewId:String(x[4]),status:'ACTIVE'}})));
  for(const worker of workers)await tx.assignment.create({data:{...base,projectId:project.id,workerId:worker.id,role:'Field worker',status:'ACTIVE',startDate:d(-14)}});
  if(workerHash)await tx.user.create({data:{orgId:org.id,name:workers[0].name,email:'worker1@demo.example',passwordHash:workerHash,role:'WORKER',workerId:workers[0].id}});
  const rate=await tx.rate.create({data:{...base,code:'DR-01',name:'Drywall installation',payMode:'PIECEWORK',unit:'sq ft',rate:0.344,status:'ACTIVE'}});
  const weekday=(today.getUTCDay()+6)%7;
  const labour=[{worker:workers[0],mode:'HOURLY',hours:8,quantity:0,rate:35,status:'SUBMITTED',day:d(0)},{worker:workers[1],mode:'HOURLY',hours:7.5,quantity:0,rate:38,status:'APPROVED',day:d(-Math.min(weekday,1))},{worker:workers[2],mode:'PIECEWORK',hours:0,quantity:2400,rate:.344,status:'APPROVED',day:d(-Math.min(weekday,2))},{worker:workers[3],mode:'PIECEWORK',hours:0,quantity:1836,rate:.344,status:'DRAFT',day:d(0)}];
  for(const l of labour)await tx.timesheet.create({data:{...base,projectId:project.id,workerId:l.worker.id,locationId:location.id,workDate:l.day,payMode:l.mode,hours:l.hours,quantity:l.quantity,rate:l.rate,rateId:l.mode==='PIECEWORK'?rate.id:null,amountCents:calculateCents(l.mode==='HOURLY'?l.hours:l.quantity,l.rate),status:l.status,approvedAt:l.status==='APPROVED'?today:null,approvedBy:l.status==='APPROVED'?admin.id:null}});
  for(const [i,name] of ['Corridor fireboard','Frame suites','Correct snag','Inspect drywall','Prepare next floor'].entries())await tx.task.create({data:{...base,name,projectId:project.id,workerId:workers[i].id,locationId:location.id,priority:i===0?'HIGH':'NORMAL',dueDate:d(i-1),unit:'sq ft',status:i===0?'IN_PROGRESS':'OPEN',targetQty:1836,completedQty:i===0?1350:0}});
  const material=await tx.material.create({data:{...base,code:'DW-58X',name:'5/8 in. fire-rated drywall',unit:'sheet',unitCost:19.5,status:'ACTIVE'}});
  const supplier=await tx.supplier.create({data:{...base,name:'Ontario Building Supply',city:'Toronto',province:'Ontario',status:'ACTIVE'}});
  await tx.purchaseOrder.create({data:{...base,projectId:project.id,supplierId:supplier.id,materialId:material.id,requiredDate:d(3),quantity:120,receivedQty:0,unitCost:19.5,amountCents:234000,status:'SUBMITTED'}});
  await tx.materialUsage.create({data:{...base,projectId:project.id,locationId:location.id,materialId:material.id,workDate:d(),quantity:38,unitCost:19.5,amountCents:74100}});
  await tx.safetyAssessment.create({data:{...base,projectId:project.id,workerId:workers[0].id,locationId:location.id,workDate:d(),activity:'Steel framing',hazards:'Hand tools, manual handling, noise',controls:'Review task-specific controls with supervisor',inspection:true,acknowledged:true,risk:'LOW',status:'SUBMITTED',signedAt:today}});
  for(const [i,p] of projects.entries()){
   const loc=i===0?location:await tx.location.create({data:{...base,projectId:p.id,kind:'Building',name:'Main building',area:18000,unit:'sq ft'}});
   await tx.progressRecord.create({data:{...base,projectId:p.id,locationId:loc.id,trade:'Drywall',workDate:d(),targetQty:10000,completedQty:[6800,4400,8200,2700][i],unit:'sq ft'}});
  }
  await tx.qualification.create({data:{...base,workerId:workers[0].id,name:'Site orientation',issued:d(-30),expires:d(335),status:'VALID'}});
  await tx.auditLog.create({data:{orgId:org.id,actorId:admin.id,action:'SEED_DEMO',resource:'organisation',recordId:org.id}});
 },{timeout:30000});
 console.log('Workspace and administrator created.'+(demo?' Fictional demo data loaded.':''));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>db.$disconnect());
