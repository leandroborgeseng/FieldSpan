import { z } from 'zod';

export type Role = 'ADMIN' | 'MANAGER' | 'WORKER';
export type Field = { key: string; label: string; type: 'text'|'textarea'|'date'|'number'|'money'|'select'|'reference'|'email'|'checkbox'; required?: boolean; choices?: string[]; ref?: ResourceKey; initial?: string|number|boolean|''; min?: number; max?: number; precision?: number; readOnly?: boolean; };
export type ResourceKey = 'clients'|'projects'|'locations'|'workers'|'crews'|'assignments'|'qualifications'|'rates'|'timesheets'|'tasks'|'work-orders'|'materials'|'material-usage'|'suppliers'|'purchase-orders'|'safety'|'incidents'|'progress'|'documents'|'daily-logs'|'change-orders'|'cost-codes';
export type ResourceDefinition = { title: string; singular: string; module: string; description: string; fields: Field[]; columns: string[]; worker?: 'read'|'own'|'create'|'project'; statuses?: string[]; transitions?: Record<string,string[]>; };
export type CostCategory = 'LABOUR'|'MATERIAL'|'EQUIPMENT'|'SUBCONTRACT'|'OTHER';
export const costCategories: CostCategory[] = ['LABOUR','MATERIAL','EQUIPMENT','SUBCONTRACT','OTHER'];
const text=(key:string,label:string,required=true):Field=>({key,label,type:'text',required});
const note=(key='notes',label='Notes'):Field=>({key,label,type:'textarea'});
const date=(key:string,label:string,required=true):Field=>({key,label,type:'date',required});
const num=(key:string,label:string,initial:number|''=0,max=1e7,precision=2):Field=>({key,label,type:'number',required:true,min:0,max,precision,initial});
const money=(key:string,label:string,initial:number|''=0,precision=2):Field=>({...num(key,label,initial,1e8,precision),type:'money'});
const select=(key:string,label:string,choices:string[],initial=choices[0]):Field=>({key,label,type:'select',required:true,choices,initial});
const ref=(key:string,label:string,resource:ResourceKey,required=true):Field=>({key,label,type:'reference',required,ref:resource});
const check=(key:string,label:string):Field=>({key,label,type:'checkbox',initial:false});
export const provinces=['Alberta','British Columbia','Manitoba','New Brunswick','Newfoundland and Labrador','Northwest Territories','Nova Scotia','Nunavut','Ontario','Prince Edward Island','Québec','Saskatchewan','Yukon'];
const active=['ACTIVE','INACTIVE'];
const flow=['DRAFT','SUBMITTED','APPROVED','RETURNED'];
const work=['OPEN','IN_PROGRESS','COMPLETE','CANCELLED'];
const workTransitions={OPEN:['IN_PROGRESS','CANCELLED'],IN_PROGRESS:['OPEN','COMPLETE','CANCELLED'],COMPLETE:[],CANCELLED:[]};
const reviewTransitions={DRAFT:['SUBMITTED'],RETURNED:['SUBMITTED'],SUBMITTED:['APPROVED','RETURNED'],APPROVED:[]};
const dailyLogStatuses=['DRAFT','SUBMITTED','APPROVED','RETURNED','CLOSED'];
const dailyLogTransitions={DRAFT:['SUBMITTED'],RETURNED:['SUBMITTED'],SUBMITTED:['APPROVED','RETURNED'],APPROVED:['CLOSED'],CLOSED:['DRAFT']};
const changeOrderStatuses=['DRAFT','SUBMITTED','APPROVED','REJECTED','VOID'];
const changeOrderTransitions={DRAFT:['SUBMITTED'],SUBMITTED:['APPROVED','REJECTED','VOID'],APPROVED:['VOID'],REJECTED:[],VOID:[]};
export const resources: Record<ResourceKey,ResourceDefinition>={
 clients:{title:'Builders & clients',singular:'client',module:'Organisation',description:'Manage general contractors, developers and customer contacts.',fields:[text('name','Company name'),text('contact','Contact name',false),{key:'email',label:'Email',type:'email'},text('phone','Phone',false),text('city','City'),select('province','Province',provinces,'Ontario'),select('status','Status',active),note()],columns:['name','contact','city','province','status']},
 projects:{title:'Project portfolio',singular:'project',module:'Projects',description:'Manage worksites, schedules, budgets and responsible managers.',worker:'read',fields:[text('name','Project name'),text('code','Reference'),ref('clientId','Builder / client','clients',false),text('city','City'),select('province','Province',provinces,'Ontario'),text('manager','Project manager',false),date('startDate','Start date'),date('endDate','Target completion'),money('contractValue','Contract value (CAD)'),select('units','Measurement',['Imperial','Metric']),select('status','Status',['ACTIVE','ON_HOLD','COMPLETE','ARCHIVED']),note()],columns:['name','code','city','manager','contractValue','status']},
 locations:{title:'Buildings, floors & units',singular:'location',module:'Projects',description:'Maintain work areas and construction hierarchy.',worker:'read',fields:[ref('projectId','Project','projects'),select('kind','Type',['Building','Floor','Unit','Common area']),ref('parentId','Parent location','locations',false),text('name','Name / code'),num('area','Measured area'),select('unit','Measurement unit',['sq ft','m²','each']),note()],columns:['name','projectId','kind','parentId','area','unit']},
 workers:{title:'Worker directory',singular:'worker',module:'Workforce',description:'Manage field workers, trade, crew and remuneration.',fields:[text('name','Full name'),{key:'email',label:'Email',type:'email'},text('phone','Phone',false),text('trade','Trade'),ref('crewId','Crew','crews',false),select('payMode','Pay mode',['HOURLY','PIECEWORK']),money('hourlyRate','Hourly rate (CAD)',35),select('status','Status',active)],columns:['name','trade','crewId','payMode','status']},
 crews:{title:'Crew management',singular:'crew',module:'Workforce',description:'Organise teams and crew leadership.',fields:[text('name','Crew name'),text('trade','Trade'),ref('leadId','Crew lead','workers',false),select('status','Status',active)],columns:['name','trade','leadId','status']},
 assignments:{title:'Project assignments',singular:'assignment',module:'Workforce',description:'Assign workers and crews to worksites.',worker:'own',fields:[ref('projectId','Project','projects'),ref('workerId','Worker','workers'),text('role','Site role'),date('startDate','Start date'),select('status','Status',active)],columns:['projectId','workerId','role','startDate','status']},
 qualifications:{title:'Qualifications & training',singular:'qualification',module:'Workforce',description:'Track certifications and their expiry dates.',worker:'own',fields:[ref('workerId','Worker','workers'),text('name','Qualification'),date('issued','Issued date'),date('expires','Expiry date',false),text('evidence','Evidence reference',false),select('status','Status',['VALID','REVIEW','EXPIRED','MISSING'])],columns:['workerId','name','issued','expires','status']},
 rates:{title:'Trade codes & rates',singular:'rate',module:'Materials',description:'Configure production and labour unit rates in CAD.',worker:'read',fields:[text('code','Trade code'),text('name','Description'),select('payMode','Pay mode',['HOURLY','PIECEWORK']),select('unit','Unit',['hour','sq ft','m²','each','linear ft']),money('rate','Rate (CAD / unit)',0,4),select('status','Status',active)],columns:['code','name','payMode','unit','rate','status']},
 timesheets:{title:'Timesheet register',singular:'timesheet',module:'Timesheets',description:'Record hourly and piecework labour, submit and approve entries.',worker:'create',fields:[ref('projectId','Project','projects'),ref('workerId','Worker','workers'),ref('locationId','Work area','locations',false),ref('costCodeId','Cost code','cost-codes',false),date('workDate','Work date'),select('payMode','Pay mode',['HOURLY','PIECEWORK']),num('hours','Hours worked','',24),num('quantity','Piecework quantity',''),ref('rateId','Trade / rate code','rates',false),money('rate','Pay rate (CAD)','',4),note()],columns:['workerId','projectId','workDate','payMode','hours','quantity','rate','amountCents','costCodeId','status'],statuses:flow,transitions:reviewTransitions},
 tasks:{title:'Task register',singular:'task',module:'Planning',description:'Plan, assign and complete field activities.',worker:'own',fields:[text('name','Task name'),ref('projectId','Project','projects'),ref('locationId','Work area','locations',false),ref('workerId','Assigned worker','workers',false),select('priority','Priority',['NORMAL','HIGH','LOW']),date('dueDate','Due date'),num('targetQty','Target quantity'),num('completedQty','Completed quantity'),select('unit','Unit',['sq ft','m²','each','hour']),note()],columns:['name','projectId','workerId','dueDate','priority','status'],statuses:work,transitions:workTransitions},
 'work-orders':{title:'Work order register',singular:'work order',module:'Planning',description:'Create, assign and track corrective or planned work orders.',worker:'own',fields:[text('name','Work order name'),ref('projectId','Project','projects'),ref('workerId','Assigned worker','workers',false),ref('locationId','Work area','locations',false),select('priority','Priority',['NORMAL','HIGH','LOW']),date('dueDate','Due date'),note('notes','Scope of work')],columns:['name','projectId','workerId','dueDate','priority','status'],statuses:work,transitions:workTransitions},
 materials:{title:'Material catalogue',singular:'material',module:'Materials',description:'Standardise item codes, measurements and unit costs.',fields:[text('code','Item code'),text('name','Material name'),select('unit','Unit',['each','sheet','box','bag','sq ft','m²','linear ft']),money('unitCost','Unit cost (CAD)'),select('status','Status',active),note()],columns:['code','name','unit','unitCost','status']},
 'material-usage':{title:'Material usage by floor',singular:'material usage',module:'Materials',description:'Record actual consumption by project and location.',fields:[ref('projectId','Project','projects'),ref('locationId','Location','locations',false),ref('materialId','Material','materials'),ref('costCodeId','Cost code','cost-codes',false),date('workDate','Usage date'),num('quantity','Quantity'),money('unitCost','Unit cost (CAD)'),note()],columns:['projectId','locationId','materialId','workDate','quantity','unitCost','amountCents','costCodeId']},
 suppliers:{title:'Supplier directory',singular:'supplier',module:'Procurement',description:'Maintain supplier contact and commercial details.',fields:[text('name','Supplier name'),text('contact','Contact name',false),{key:'email',label:'Email',type:'email'},text('phone','Phone',false),text('city','City'),select('province','Province',provinces,'Ontario'),select('status','Status',active),note()],columns:['name','contact','city','province','status']},
 'purchase-orders':{title:'Purchase orders',singular:'purchase order',module:'Procurement',description:'Submit, authorise, order and receive material purchases.',fields:[ref('projectId','Project','projects'),ref('supplierId','Supplier','suppliers'),ref('materialId','Material','materials'),ref('costCodeId','Cost code','cost-codes',false),date('requiredDate','Required delivery'),num('quantity','Ordered quantity',1),money('unitCost','Unit cost (CAD)'),num('receivedQty','Received quantity'),note()],columns:['poNumber','supplierId','projectId','requiredDate','quantity','amountCents','costCodeId','status'],statuses:['DRAFT','SUBMITTED','APPROVED','RETURNED','ORDERED','PART_RECEIVED','RECEIVED'],transitions:{...reviewTransitions,APPROVED:['ORDERED'],ORDERED:['PART_RECEIVED','RECEIVED'],PART_RECEIVED:['PART_RECEIVED','RECEIVED'],RECEIVED:[]}},
 safety:{title:'Daily JHA register',singular:'JHA',module:'Safety',description:'Capture job hazards, risk controls, inspections and worker sign-off.',worker:'create',fields:[ref('projectId','Project','projects'),ref('workerId','Worker','workers'),ref('locationId','Work area','locations',false),date('workDate','Work date'),text('activity','Work activity'),note('hazards','Identified hazards'),note('controls','Risk controls'),select('risk','Residual risk',['LOW','MEDIUM','HIGH']),check('inspection','Required equipment inspections completed'),check('acknowledged','I have reviewed and acknowledge this assessment')],columns:['projectId','workerId','workDate','activity','risk','status'],statuses:flow,transitions:reviewTransitions},
 incidents:{title:'Incidents & corrective actions',singular:'incident',module:'Safety',description:'Log safety observations, incidents and follow-up actions.',fields:[ref('projectId','Project','projects'),date('workDate','Incident date'),select('severity','Classification',['NEAR_MISS','FIRST_AID','INCIDENT','OBSERVATION']),text('name','Summary'),note('notes','Details'),note('correctiveAction','Corrective action'),ref('workerId','Assigned owner','workers',false),date('dueDate','Target close date',false)],columns:['name','projectId','workDate','severity','dueDate','status'],statuses:work,transitions:workTransitions},
 progress:{title:'Progress by floor & trade',singular:'progress record',module:'Progress',description:'Capture planned and actual quantities per trade and area.',fields:[ref('projectId','Project','projects'),ref('locationId','Work area','locations'),text('trade','Trade'),date('workDate','As-of date'),num('targetQty','Planned quantity'),num('completedQty','Completed quantity'),select('unit','Unit',['sq ft','m²','each','linear ft']),note()],columns:['projectId','locationId','trade','workDate','targetQty','completedQty','unit']},
 documents:{title:'Documents & evidence',singular:'document',module:'Documents',description:'Register document revisions and attachment metadata.',worker:'create',fields:[ref('projectId','Project','projects'),ref('workerId','Worker','workers',false),ref('taskId','Linked task','tasks',false),text('name','Document name'),select('kind','Document type',['Photo','Drawing','Certificate','Report','Other']),text('revision','Revision',false),note()],columns:['name','projectId','kind','revision','createdAt']},
 'daily-logs':{title:'Daily logs',singular:'daily log',module:'Site',description:'Record the worksite day: weather, labour, activities, deliveries, delays, visitors and photos.',worker:'project',fields:[
  ref('projectId','Project','projects'),
  ref('locationId','Work area','locations',false),
  date('workDate','Log date'),
  select('weatherSource','Weather source',['NONE','MANUAL','OPEN_METEO'],'NONE'),
  text('weatherSummary','Weather summary',false),
  {key:'weatherTempC',label:'Temperature (°C)',type:'number',required:false,min:-50,max:60,precision:1,initial:''},
  note('weatherNotes','Weather notes'),
  note('labourNotes','Labour adjustments / notes'),
  note('activities','Activities completed'),
  note('equipmentReceived','Equipment received'),
  note('materialsReceived','Materials received'),
  note('occurrences','Occurrences & delays'),
  select('occurrenceCategory','Delay / occurrence reason',['NONE','WEATHER','MATERIAL','LABOUR','EQUIPMENT','ACCESS','OTHER'],'NONE'),
  select('occurrenceImpact','Impact',['NONE','LOW','MEDIUM','HIGH'],'NONE'),
  note('visitors','Visitors & inspections'),
  text('photoCaption','Photo caption',false),
  text('supervisorSignature','Supervisor signature',false),
 ],columns:['workDate','projectId','locationId','authorName','weatherSource','weatherSummary','status'],statuses:dailyLogStatuses,transitions:dailyLogTransitions},
 'change-orders':{title:'Change orders',singular:'change order',module:'Projects',description:'Record contract changes with line items, schedule impact and approval workflow.',fields:[
  ref('projectId','Project','projects'),
  text('title','Title'),
  note('description','Description'),
  num('scheduleImpactDays','Schedule impact (days)',0,3650,0),
 ],columns:['coNumber','title','projectId','priceTotalCents','scheduleImpactDays','status','authorName'],statuses:changeOrderStatuses,transitions:changeOrderTransitions},
 'cost-codes':{title:'Cost codes & budget',singular:'cost code',module:'Projects',description:'Project cost codes with budgeted CAD amounts by category for job costing.',fields:[
  ref('projectId','Project','projects'),
  text('code','Cost code'),
  text('description','Description'),
  select('category','Category',costCategories,'LABOUR'),
  money('budgetedAmount','Budgeted amount (CAD)',0),
  select('status','Status',active),
  note(),
 ],columns:['code','description','projectId','category','budgetedCents','status']},
};
export const resourceKeys=Object.keys(resources) as ResourceKey[];
export const isResource=(key:string):key is ResourceKey=>Object.prototype.hasOwnProperty.call(resources,key);
const ACRONYMS=new Set(['JHA','PO','CAD','EN','FR','QC']);
export const human=(status:unknown)=>{
 const parts=String(status??'').replaceAll('_',' ').split(/\s+/).filter(Boolean);
 return parts.map(part=>{
  const upper=part.toUpperCase();
  if(ACRONYMS.has(upper))return upper;
  if(part.toLowerCase()==='quebec'||part==='Québec')return 'Québec';
  return part.toLowerCase().replace(/\b\w/g,m=>m.toUpperCase());
 }).join(' ');
};
export function validateFields(key:ResourceKey,value:unknown,partial=false) {
 const shape:Record<string,z.ZodTypeAny>={};
 for(const f of resources[key].fields) {
  let schema:z.ZodTypeAny;
  if(f.type==='number'||f.type==='money') schema=z.number().finite().min(f.min??0).max(f.max??1e8).refine(v=>Math.abs(v*10**(f.precision??2)-Math.round(v*10**(f.precision??2)))<0.001,'Too many decimal places');
  else if(f.type==='checkbox') schema=z.boolean();
  else if(f.type==='select') schema=z.string().refine(v=>f.choices!.includes(v),'Choose a valid option');
  else if(f.type==='date') schema=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+'T00:00:00Z');return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===v},'Invalid date');
  else if(f.type==='email') schema=z.string().trim().email().max(254);
  else schema=z.string().trim().min(1).max(f.type==='textarea'?10000:f.type==='reference'?100:240);
  if(!f.required) schema=schema.nullable().optional();
  if(partial) schema=schema.optional();
  shape[f.key]=schema;
 }
 return z.object(shape).strict().parse(value) as Record<string,string|number|boolean|null|undefined>;
}
/**
 * CAD money helpers.
 * Rounding rule: **half-up** (ties away from zero / toward +∞ for positive amounts).
 * Values are converted through decimal strings so IEEE-754 drift (e.g. 1.005×100)
 * never feeds Math.round. All intermediate math uses BigInt; results are Int cents.
 */
export function decimalToScaledInt(value:number|string,scale:number):bigint {
 if(scale<0||scale>12||!Number.isInteger(scale))throw new Error('Invalid scale');
 let raw:string;
 if(typeof value==='number'){
  if(!Number.isFinite(value)||value<0)throw new Error('Invalid amount');
  raw=Object.is(value,-0)?'0':String(value);
  if(/e/i.test(raw))raw=value.toFixed(Math.min(scale+8,20));
 }else{
  raw=String(value).trim();
 }
 if(!/^\d+(\.\d+)?$/.test(raw))throw new Error('Invalid amount');
 const [whole,frac='']=raw.split('.');
 const padded=(frac+'0'.repeat(scale)).slice(0,scale);
 const extra=frac.slice(scale);
 let n=BigInt(whole+padded||'0');
 if(extra.length&&extra[0]>='5')n+=1n;
 return n;
}
/** Dollars → integer CAD cents (half-up). */
export function dollarsToCents(dollars:number|string):number {
 const cents=decimalToScaledInt(dollars,2);
 if(cents>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Amount too large');
 return Number(cents);
}
/** Integer half-up division for non-negative BigInt numerators. */
export function divHalfUp(numerator:bigint,denominator:bigint):bigint {
 if(denominator<=0n)throw new Error('Invalid divisor');
 if(numerator<0n)throw new Error('Invalid amount');
 return (numerator+denominator/2n)/denominator;
}
/**
 * quantity × unit price → CAD cents (half-up).
 * Quantity and rate accept up to 4 decimal places each (fixed-point ×10⁴).
 */
export function calculateCents(quantity:number|string,rate:number|string):number {
 const q=decimalToScaledInt(quantity,4);
 const r=decimalToScaledInt(rate,4);
 // (q/1e4)*(r/1e4) dollars = q*r/1e8 dollars = q*r/1e6 cents
 const cents=divHalfUp(q*r,1_000_000n);
 if(cents>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Amount too large');
 return Number(cents);
}
export function mayTransition(key:ResourceKey,from:string,to:string,role:Role):boolean {
 if(!resources[key].transitions?.[from]?.includes(to))return false;
 if(role==='WORKER'){
  if(key==='daily-logs')return to==='SUBMITTED';
  if(key==='change-orders')return false;
  return ((key==='timesheets'||key==='safety')&&to==='SUBMITTED') || ((key==='tasks'||key==='work-orders')&&['OPEN','IN_PROGRESS','COMPLETE'].includes(to));
 }
 return true;
}
/** @deprecated Prefer formatCad from @fieldspan/i18n with an active locale. Kept for call sites that have not yet threaded locale. */
export const cad=(cents:number,locale='en-CA')=>new Intl.NumberFormat(locale,{style:'currency',currency:'CAD',currencyDisplay:'narrowSymbol'}).format(cents/100);
/** @deprecated Prefer formatDate from @fieldspan/i18n with an active locale. */
export const displayDate=(value:string,locale='en-CA')=>new Date(value.length===10?value+'T12:00:00Z':value).toLocaleDateString(locale,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
