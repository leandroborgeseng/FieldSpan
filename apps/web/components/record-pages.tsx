'use client';
import {useEffect,useState,useMemo,type FormEvent} from 'react';
import Link from 'next/link';
import {useRouter,usePathname} from 'next/navigation';
import {Search,Plus,ArrowLeft,Download,Upload,LayoutGrid,List,CheckCircle2,ClipboardList,Camera,RefreshCw,AlertTriangle} from 'lucide-react';
import {resources,human,cad,calculateCents,displayDate,mayTransition,type ResourceKey,type Field} from '@fieldspan/domain';
import {api,post,patch,del,message,today,ApiError,type Actor,type Row,type Options} from './api';
import {PageHeader,Card,Button,Badge,Loading,Empty,ErrorBox,Kpi,SkeletonTable} from './ui';
import {MobileCardList,MobileBoard} from './mobile-cards';
import {ProjectJobCostSection} from './job-costing-page';
import {useI18n,statusLabel,fieldLabel,pluralLabel,type Locale} from './i18n';import {parseLocaleNumber} from '@fieldspan/i18n';
import {queueCreate,rememberList,offlineList} from './offline/sync';
import {saveDraft,getDraft} from './offline/db';
import {buildTimesheetCreatePayload} from './timesheet-payload';
import {buildPurchaseOrderCreatePayload,parseReceivedQty} from './po-payload';
import {BatchActionBar,DataTable,type DataColumn} from './data-table';
import {NUMERIC_COLUMNS} from './table-prefs';

function columnLabel(key:ResourceKey,c:string,t:(k:string)=>string){
 if(c==='amountCents'||c==='priceTotalCents')return t('col.amountCad');
 if(c==='budgetedCents')return t('col.budgetedCad');
 if(c==='createdAt')return t('col.created');
 if(c==='authorName')return t('col.author');
 if(c==='poNumber')return t('col.po');
 if(c==='coNumber')return t('col.co');
 if(c==='status')return t('col.status');
 const field=resources[key].fields.find(f=>f.key===c);
 if(field){
  const k='field.'+key+'.'+c;
  const tr=t(k);if(tr!==k)return tr;
  return field.label;
 }
 return human(c);
}
function resourceTitleKey(key:ResourceKey,t:(k:string)=>string){
 const k='resource.'+key+'.title';const tr=t(k);return tr!==k?tr:resources[key].title;
}
function resourceSingularKey(key:ResourceKey,t:(k:string)=>string){
 const k='resource.'+key+'.singular';const tr=t(k);return tr!==k?tr:resources[key].singular;
}
function resourceDescriptionKey(key:ResourceKey,t:(k:string)=>string){
 const k='resource.'+key+'.description';const tr=t(k);return tr!==k?tr:resources[key].description;
}
/** Per-entity phrase (gender/number-safe) — never concatenate "New" + singular. */
function resourcePhrase(key:ResourceKey,phrase:'new'|'create'|'details',t:(k:string)=>string,fallback:()=>string){
 const k='resource.'+key+'.'+phrase;const tr=t(k);return tr!==k?tr:fallback();
}
type ValueFmt={cad:(n:number)=>string;date:(v:string)=>string;number:(n:number)=>string;yes:string;no:string;unavailable:string};
const defaultFmt:ValueFmt={cad,date:displayDate,number:n=>n.toLocaleString('en-CA',{maximumFractionDigits:4}),yes:'Yes',no:'No',unavailable:'Unavailable / archived'};
function valueOf(key:ResourceKey,col:string,row:Record<string,any>,options:Options,fmt:ValueFmt=defaultFmt,locale:Locale='en'){
 const value=row[col];const field=resources[key].fields.find(f=>f.key===col);
 if(col==='poNumber')return typeof value==='number'?'PO-'+String(value).padStart(4,'0'):'—';
 if(col==='coNumber')return typeof value==='number'?'CO-'+String(value).padStart(3,'0'):'—';
 if(value===null||value===undefined||value==='')return '—';
 if(field?.ref)return options[col]?.find(x=>x.id===value)?.label??fmt.unavailable;
 if(col==='amountCents'||col==='priceTotalCents'||col==='costTotalCents'||col==='budgetedCents')return fmt.cad(Number(value));
 if(field?.type==='money')return field.precision===4?fmt.cad(Math.round(Number(value)*10000)/100):fmt.cad(Math.round(Number(value)*100));
 if(field?.type==='date'||col==='createdAt')return fmt.date(String(value));
 if(typeof value==='boolean')return value?fmt.yes:fmt.no;
 if(field?.type==='number')return fmt.number(Number(value));
 if(field?.type==='select')return statusLabel(String(value),locale);
 return String(value);
}
const label=(key:ResourceKey,c:string,t:(k:string)=>string=k=>k)=>columnLabel(key,c,t);
function longDate(value:string,locale:Locale='en'){
 try{return new Date(value.length===10?value+'T12:00:00Z':value).toLocaleDateString(locale==='en'?'en-CA':locale,{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});}
 catch{return displayDate(value,locale==='en'?'en-CA':locale);}
}
const emptyCopy=(resource:ResourceKey,t:(k:string)=>string)=>{
 if(resource==='timesheets')return t('empty.timesheets');
 if(resource==='tasks')return t('empty.tasks');
 if(resource==='safety')return t('empty.safety');
 if(resource==='daily-logs')return t('empty.dailyLogs');
 if(resource==='change-orders')return t('empty.changeOrders');
 if(resource==='cost-codes')return t('empty.costCodes');
 return t('empty.generic');
};
const APPROVAL_RESOURCES=new Set(['timesheets','purchase-orders','safety','daily-logs','change-orders']);

function ConfirmDeleteModal({open,onClose,onConfirm,busy,title,body}:{open:boolean;onClose:()=>void;onConfirm:()=>void;busy?:boolean;title:string;body:string}){
 const {t}=useI18n();
 if(!open)return null;
 return <div className="cmdk-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div className="modal-card" role="dialog" aria-modal="true" aria-label={title}>
   <h2>{title}</h2>
   <p className="muted">{body}</p>
   <div className="modal-footer">
    <Button variant="outline" type="button" onClick={onClose}>{t('cancel')}</Button>
    <Button type="button" disabled={busy} onClick={onConfirm}>{t('action.delete')}</Button>
   </div>
  </div>
 </div>;
}

function ReturnModal({open,onClose,onConfirm,busy,mode='return'}:{open:boolean;onClose:()=>void;onConfirm:(note:string)=>void;busy?:boolean;mode?:'return'|'reject'}){
 const {t}=useI18n();
 const [note,setNote]=useState('');
 const [err,setErr]=useState('');
 useEffect(()=>{if(open){setNote('');setErr('');}},[open]);
 if(!open)return null;
 const title=mode==='reject'?t('co.reject'):t('action.return');
 const help=mode==='reject'?t('co.reasonRequired'):t('return.help');
 const reason=mode==='reject'?t('co.reason'):t('return.reason');
 const required=mode==='reject'?t('co.reasonRequired'):t('return.required');
 return <div className="cmdk-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div className="modal-card" role="dialog" aria-modal="true" aria-label={title}>
   <h2>{title}</h2>
   <p className="muted">{help}</p>
   <label htmlFor="return-reason">{reason}<textarea id="return-reason" rows={4} value={note} onChange={e=>setNote(e.target.value)} required/></label>
   {err&&<ErrorBox error={err}/>}
   <div className="modal-footer">
    <Button variant="outline" type="button" onClick={onClose}>{t('cancel')}</Button>
    <Button type="button" disabled={busy} onClick={()=>{if(!note.trim()){setErr(required);return;}onConfirm(note.trim());}}>{title}</Button>
   </div>
  </div>
 </div>;
}

export function ApprovalsPage({actor}:{actor:Actor}){
 const {t,locale,intl,formatCad,formatDate,formatNumber,translateError}=useI18n();
 const fmt:ValueFmt={cad:formatCad,date:v=>formatDate(v),number:n=>formatNumber(n,{maximumFractionDigits:4}),yes:t('yes'),no:t('no'),unavailable:t('unavailable')};
 const [tab,setTab]=useState<'timesheets'|'purchase-orders'|'safety'|'daily-logs'|'change-orders'>('timesheets');
 const [data,setData]=useState<{counts:{timesheets:number;purchaseOrders:number;safety:number;dailyLogs:number;changeOrders:number};timesheets:Row[];purchaseOrders:Row[];safety:Row[];dailyLogs:Row[];changeOrders:Row[]}|null>(null);
 const [options,setOptions]=useState<Record<string,Options>>({});
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [fromCache,setFromCache]=useState('');
 const [selected,setSelected]=useState<Set<string>>(new Set());
 const [busy,setBusy]=useState(false);
 const [returnOpen,setReturnOpen]=useState(false);
 const [returnTargets,setReturnTargets]=useState<Row[]>([]);
 const [notice,setNotice]=useState('');
 const resource=tab;
 const rows=tab==='timesheets'?data?.timesheets??[]:tab==='purchase-orders'?data?.purchaseOrders??[]:tab==='daily-logs'?data?.dailyLogs??[]:tab==='change-orders'?data?.changeOrders??[]:data?.safety??[];
 async function load(){
  setLoading(true);setError('');setFromCache('');
  try{
   const [queue,tsOpt,poOpt,sfOpt,dlOpt,coOpt]=await Promise.all([
    api<any>('/workspace/approvals'),
    api<Options>('/records/timesheets/options'),
    api<Options>('/records/purchase-orders/options'),
    api<Options>('/records/safety/options'),
    api<Options>('/records/daily-logs/options'),
    api<Options>('/records/change-orders/options'),
   ]);
   setData(queue);setOptions({timesheets:tsOpt,'purchase-orders':poOpt,safety:sfOpt,'daily-logs':dlOpt,'change-orders':coOpt});
  }catch(e){
   setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e));
  }finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 useEffect(()=>{setSelected(new Set());},[tab]);
 const cols:DataColumn[]=(resources[resource].columns).map(c=>({key:c,label:label(resource,c,t),numeric:NUMERIC_COLUMNS.has(c)}));
 async function transitionOne(row:Row,status:string,note?:string){
  return post('/records/'+resource+'/'+row.id+'/transition',{version:row.version,status,note});
 }
 async function approveRows(targets:Row[]){
  setBusy(true);setNotice('');setError('');
  try{
   const result=await post('/records/'+resource+'/batch-transition',{items:targets.map(r=>({id:r.id,version:r.version,status:'APPROVED'}))});
   setNotice(t('batch.result',{ok:result.ok,failed:result.failed}));
   setSelected(new Set());await load();
  }catch(e){setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e));}finally{setBusy(false);}
 }
 async function returnRows(targets:Row[],note:string){
  setBusy(true);setNotice('');setError('');
  try{
   const status=resource==='change-orders'?'REJECTED':'RETURNED';
   const result=await post('/records/'+resource+'/batch-transition',{items:targets.map(r=>({id:r.id,version:r.version,status,note}))});
   setNotice(t('batch.result',{ok:result.ok,failed:result.failed}));
   setSelected(new Set());setReturnOpen(false);await load();
  }catch(e){setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e));}finally{setBusy(false);}
 }
 const counts=data?.counts??{timesheets:0,purchaseOrders:0,safety:0,dailyLogs:0,changeOrders:0};
 return <><PageHeader title={t('approvals.title')} description={t('approvals.description')}/>
  <div className="subnav">
   <button type="button" className={tab==='timesheets'?'selected':''} onClick={()=>setTab('timesheets')}>{t('approvals.timesheets')} ({counts.timesheets})</button>
   <button type="button" className={tab==='purchase-orders'?'selected':''} onClick={()=>setTab('purchase-orders')}>{t('approvals.pos')} ({counts.purchaseOrders})</button>
   <button type="button" className={tab==='safety'?'selected':''} onClick={()=>setTab('safety')}>{t('approvals.jhas')} ({counts.safety})</button>
   <button type="button" className={tab==='daily-logs'?'selected':''} onClick={()=>setTab('daily-logs')}>{t('approvals.dailyLogs')} ({counts.dailyLogs})</button>
   <button type="button" className={tab==='change-orders'?'selected':''} onClick={()=>setTab('change-orders')}>{t('approvals.changeOrders')} ({counts.changeOrders})</button>
   <Link href="/timesheets">{t('approvals.allTimesheets')}</Link>
  </div>
  {notice&&<div role="status" className="success"><CheckCircle2 size={18}/>{notice}</div>}
  <ErrorBox error={error}/>
  <Card className="table-panel">
   {loading?<SkeletonTable/>:rows.length===0?<Empty title={t('approvals.empty')} description={t('approvals.emptyHelp')}/>:<>
    <DataTable listKey={'approvals:'+resource} columns={cols} rows={rows} ariaLabel={t('approvals.title')}
     hrefFor={r=>'/'+resource+'/'+r.id} selectable selectedIds={selected}
     onToggle={id=>setSelected(s=>{const n=new Set(s);if(n.has(id))n.delete(id);else n.add(id);return n;})}
     onToggleAll={(ids,checked)=>setSelected(checked?new Set(ids):new Set())}
     renderCell={(row,key)=>key==='status'?statusLabel(String(row.status),locale):valueOf(resource,key,row,options[resource]||{},fmt,locale)}
     rowActions={row=>[
      {id:'approve',label:t('action.approve'),tone:'primary',onClick:()=>void approveRows([row as Row])},
      {id:'return',label:resource==='change-orders'?t('co.reject'):t('action.return'),onClick:()=>{setReturnTargets([row as Row]);setReturnOpen(true);}},
      {id:'open',label:t('action.open'),onClick:()=>{window.location.href='/'+resource+'/'+row.id;}},
     ]}/>
    <ul className="mobile-card-list approvals-mobile-list">{rows.map(row=>{
     const reject=resource==='change-orders';
     return <li key={row.id} className="mobile-card approval-card">
      <div className="mobile-card-row1"><strong>{resource==='change-orders'?('CO-'+String(row.coNumber??'').padStart(3,'0')+' · '+String(row.title||'')):resource==='timesheets'?String(row.workDate):resource==='purchase-orders'?('PO-'+String(row.poNumber??'').padStart(4,'0')):resource==='daily-logs'?String(row.workDate):String(row.activity||row.title||row.id)}</strong><span className="badge badge-rich amber">{statusLabel(String(row.status),locale)}</span></div>
      <div className="mobile-card-row2">{valueOf(resource,'projectId',row,options[resource]||{},fmt,locale)}{row.authorName?(' · '+String(row.authorName)):''}</div>
      <div className="mobile-card-row3 approval-card-actions">
       <Button size="sm" disabled={busy} onClick={()=>void approveRows([row as Row])}>{t('action.approve')}</Button>
       <Button size="sm" variant="outline" disabled={busy} onClick={()=>{setReturnTargets([row as Row]);setReturnOpen(true);}}>{reject?t('co.reject'):t('action.return')}</Button>
       <Button size="sm" variant="ghost" onClick={()=>{window.location.href='/'+resource+'/'+row.id;}}>{t('action.open')}</Button>
      </div>
     </li>;
    })}</ul>
   </>}
  </Card>
  <BatchActionBar count={selected.size} busy={busy}
   returnLabel={resource==='change-orders'?t('co.reject'):undefined}
   onApprove={()=>void approveRows(rows.filter(r=>selected.has(r.id)))}
   onReturn={()=>{setReturnTargets(rows.filter(r=>selected.has(r.id)));setReturnOpen(true);}}
   onClear={()=>setSelected(new Set())}/>
  <ReturnModal open={returnOpen} busy={busy} mode={resource==='change-orders'?'reject':'return'} onClose={()=>setReturnOpen(false)} onConfirm={note=>void returnRows(returnTargets,note)}/>
 </>;
}

export function RecordList({resource,actor,defaultFilter='',defaultBoard=false}:{resource:ResourceKey;actor:Actor;defaultFilter?:string;defaultBoard?:boolean}){
 const {t,locale,intl,formatCad,formatDate,formatNumber,translateError}=useI18n();
 const fmt:ValueFmt={cad:formatCad,date:v=>formatDate(v),number:n=>formatNumber(n,{maximumFractionDigits:4}),yes:t('yes'),no:t('no'),unavailable:t('unavailable')};
 const router=useRouter();const pathname=usePathname();
 const initialQs=typeof window!=='undefined'?new URLSearchParams(window.location.search):null;
 const def=resources[resource];const [data,setData]=useState<Row[]>([]);const [options,setOptions]=useState<Options>({});const [total,setTotal]=useState(0);const [offset,setOffset]=useState(0);const [filter,setFilter]=useState(()=>initialQs?.get('status')||defaultFilter);const [search,setSearch]=useState(()=>initialQs?.get('q')||'');const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [board,setBoard]=useState(defaultBoard);const [lastUpdated,setLastUpdated]=useState('');const [fromCache,setFromCache]=useState('');
 const [selected,setSelected]=useState<Set<string>>(new Set());
 const [busy,setBusy]=useState(false);const [returnOpen,setReturnOpen]=useState(false);const [returnTargets,setReturnTargets]=useState<Row[]>([]);const [notice,setNotice]=useState('');
 const size=100;
 const canApprove=actor.role!=='WORKER'&&APPROVAL_RESOURCES.has(resource);
 useEffect(()=>{
  if(defaultFilter==='SUBMITTED')return;
  const params=new URLSearchParams();
  if(filter)params.set('status',filter);
  if(search.trim())params.set('q',search.trim());
  const qs=params.toString();
  const next=qs?pathname+'?'+qs:pathname;
  const cur=pathname+(window.location.search||'');
  if(next!==cur)router.replace(next,{scroll:false});
 },[filter,search,pathname,router,defaultFilter]);
 useEffect(()=>{let active=true;setLoading(true);setError('');setFromCache('');Promise.all([api<{items:Row[];total:number}>('/records/'+resource+'?offset='+offset+'&limit='+size),api<Options>('/records/'+resource+'/options')]).then(([r,o])=>{if(active){setData(r.items);setTotal(r.total);setOptions(o);setLastUpdated(new Date().toLocaleTimeString(intl,{hour:'2-digit',minute:'2-digit'}));void rememberList(resource,r);}}).catch(async e=>{if(!active)return;const cached=await offlineList(resource);if(cached?.data&&typeof cached.data==='object'&&cached.data&&'items' in (cached.data as object)){const r=cached.data as {items:Row[];total:number};setData(r.items);setTotal(r.total);setLastUpdated(new Date(cached.updatedAt).toLocaleTimeString(intl,{hour:'2-digit',minute:'2-digit'}));setFromCache(new Date(cached.updatedAt).toLocaleTimeString(intl,{hour:'2-digit',minute:'2-digit'}));setError('');}else setError(mapLoadError(e,def.title,translateError,t));}).finally(()=>active&&setLoading(false));return ()=>{active=false}},[resource,offset,locale,translateError,t,def.title]);
 const visible=useMemo(()=>data.filter(r=>(!filter||r.status===filter)&&(!search||def.columns.some(c=>valueOf(resource,c,r,options,fmt,locale).toLowerCase().includes(search.toLowerCase())))),[data,filter,search,def,resource,options,fmt]);
 const columns=def.columns.filter(c=>!(actor.role==='WORKER'&&resource==='projects'&&c==='contractValue')).map(c=>({key:c,label:label(resource,c,t),numeric:NUMERIC_COLUMNS.has(c)}));
 const statuses=def.statuses??def.fields.find(f=>f.key==='status')?.choices??[];
 const canCreate=actor.role!=='WORKER'||def.worker==='create'||def.worker==='project';
 const title=defaultFilter==='SUBMITTED'?t('approvals.title'):resourceTitleKey(resource,t);
 const description=defaultFilter==='SUBMITTED'?t('approvals.description'):resourceDescriptionKey(resource,t);
 const searching=!!(search||filter);
 async function approveRows(targets:Row[]){
  setBusy(true);setNotice('');try{
   const result=await post('/records/'+resource+'/batch-transition',{items:targets.map(r=>({id:r.id,version:r.version,status:'APPROVED'}))});
   setNotice(t('batch.result',{ok:result.ok,failed:result.failed}));setSelected(new Set());
   const r=await api<{items:Row[];total:number}>('/records/'+resource+'?offset='+offset+'&limit='+size);setData(r.items);setTotal(r.total);
  }catch(e){setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e));}finally{setBusy(false);}
 }
 async function returnRows(targets:Row[],note:string){
  setBusy(true);try{
   const result=await post('/records/'+resource+'/batch-transition',{items:targets.map(r=>({id:r.id,version:r.version,status:'RETURNED',note}))});
   setNotice(t('batch.result',{ok:result.ok,failed:result.failed}));setSelected(new Set());setReturnOpen(false);
   const r=await api<{items:Row[];total:number}>('/records/'+resource+'?offset='+offset+'&limit='+size);setData(r.items);setTotal(r.total);
  }catch(e){setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e));}finally{setBusy(false);}
 }
 const singular=resourceSingularKey(resource,t);
 const newLabel=resourcePhrase(resource,'new',t,()=>t('editor.new',{name:singular}));
 return <><PageHeader title={title} description={description} action={canCreate&&!(defaultFilter==='SUBMITTED')&&<Button asChild><Link href={'/'+resource+'/new'}><Plus size={18}/> {newLabel}</Link></Button>}/>
 {resource==='timesheets'&&!defaultFilter&&<div className="subnav"><Link href="/timesheets" className="selected">{t('approvals.all')}</Link><Link href="/weekly">{t('nav.weekly')}</Link><Link href="/approvals">{t('nav.approvals')}</Link></div>}
 {resource==='tasks'&&<div className="subnav"><button onClick={()=>setBoard(false)} className={!board?'selected':''}><List size={16}/> {t('tasks.list')}</button><button onClick={()=>setBoard(true)} className={board?'selected':''}><LayoutGrid size={16}/> {t('tasks.board')}</button></div>}
 {fromCache&&<div className="cache-banner" role="status">{t('state.cached',{t:fromCache})}</div>}
 {notice&&<div role="status" className="success"><CheckCircle2 size={18}/>{notice}</div>}
 <Card className="table-panel"><div className="toolbar"><div className="search"><Search size={18}/><input placeholder={t('table.search',{name:title})} aria-label={t('table.search',{name:title})} value={search} onChange={e=>setSearch(e.target.value)}/></div>{statuses.length>0&&<select aria-label={t('table.filterStatus')} value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{t('table.allStatuses')}</option>{statuses.map(s=><option key={s} value={s}>{statusLabel(s,locale)}</option>)}</select>}{!loading&&<span className="record-count">{pluralLabel(locale,'table.shown',visible.length)} · {pluralLabel(locale,'table.total',total)}</span>}</div>
 {loading?<SkeletonTable ariaBusy/>:error?<div className="state-error"><ErrorBox error={error}/><Button variant="outline" onClick={()=>{setOffset(o=>o);setError('');void (async()=>{setLoading(true);try{const [r,o]=await Promise.all([api<{items:Row[];total:number}>('/records/'+resource+'?offset='+offset+'&limit='+size),api<Options>('/records/'+resource+'/options')]);setData(r.items);setTotal(r.total);setOptions(o);setFromCache('');}catch(e){setError(mapLoadError(e,def.title,translateError,t));}finally{setLoading(false);}})();}}>{t('state.retry')}</Button></div>
 :visible.length===0?<Empty title={searching?t('state.noResults',{q:search||filter}):emptyCopy(resource,t).split('.')[0]} description={searching?t('state.clearFiltersHelp'):emptyCopy(resource,t)} action={searching?<Button variant="outline" onClick={()=>{setSearch('');setFilter(defaultFilter);}}>{t('state.clearFilters')}</Button>:canCreate?<Button asChild><Link href={'/'+resource+'/new'}>{newLabel}</Link></Button>:undefined}/>
 :board&&resource==='tasks'?<>
  <div className="desktop-board board">{statuses.map(status=><div className="board-column" key={status}><div className="board-head"><Badge value={status}/><b>{visible.filter(r=>r.status===status).length}</b></div>{visible.filter(r=>r.status===status).map(r=><Link className="task-card" key={r.id} href={'/tasks/'+r.id}><strong>{r.name}</strong><small>{valueOf(resource,'projectId',r,options,fmt,locale)}</small><Badge value={r.priority}/><small>{t('mobile.due',{date:valueOf(resource,'dueDate',r,options,fmt,locale)})}</small></Link>)}</div>)}</div>
  <MobileBoard rows={visible} statuses={statuses} options={options}/>
 </>:<>
  <DataTable listKey={resource} columns={columns} rows={visible} ariaLabel={title} hrefFor={r=>'/'+resource+'/'+r.id}
   selectable={canApprove} selectedIds={selected}
   onToggle={id=>setSelected(s=>{const n=new Set(s);if(n.has(id))n.delete(id);else n.add(id);return n;})}
   onToggleAll={(ids,checked)=>setSelected(checked?new Set(ids):new Set())}
   renderCell={(row,key)=>{
    if(key==='status')return <Badge value={row[key]}/>;
    if(key==='risk')return <span className={'badge-rich badge '+(row.risk==='HIGH'?'red':row.risk==='MEDIUM'?'amber':'green')}><AlertTriangle size={12}/> {statusLabel(String(row.risk),locale)}</span>;
    if(resource==='timesheets'&&((row.payMode==='HOURLY'&&key==='quantity')||(row.payMode==='PIECEWORK'&&key==='hours')))return '—';
    return valueOf(resource,key,row,options,fmt,locale);
   }}
   rowActions={canApprove?(row)=>{
    const can=row.status==='SUBMITTED'&&mayTransition(resource,'SUBMITTED','APPROVED',actor.role);
    if(!can)return [{id:'open',label:t('action.open'),onClick:()=>{window.location.href='/'+resource+'/'+row.id;}}];
    return [
     {id:'approve',label:t('action.approve'),tone:'primary',onClick:()=>void approveRows([row as Row])},
     {id:'return',label:t('action.return'),onClick:()=>{setReturnTargets([row as Row]);setReturnOpen(true);}},
     {id:'open',label:t('action.open'),onClick:()=>{window.location.href='/'+resource+'/'+row.id;}},
    ];
   }:undefined}/>
  <MobileCardList resource={resource} rows={visible} options={options}/>
 </>}
 {(total>size)&&<div className="pagination"><span>{total?offset+1:0}–{Math.min(offset+size,total)} of {total}</span><div><Button variant="outline" size="sm" disabled={offset===0||loading} onClick={()=>setOffset(x=>Math.max(0,x-size))}>{t('table.prev')}</Button><Button variant="outline" size="sm" disabled={offset+size>=total||loading} onClick={()=>setOffset(x=>x+size)}>{t('table.next')}</Button></div></div>}
 {lastUpdated&&!loading&&<p className="muted table-updated">{t('lastUpdated',{t:lastUpdated})}</p>}
 </Card>
 {canApprove&&<BatchActionBar count={selected.size} busy={busy}
  onApprove={()=>void approveRows(visible.filter(r=>selected.has(r.id)&&r.status==='SUBMITTED'))}
  onReturn={()=>{setReturnTargets(visible.filter(r=>selected.has(r.id)&&r.status==='SUBMITTED'));setReturnOpen(true);}}
  onClear={()=>setSelected(new Set())}/>}
 <ReturnModal open={returnOpen} busy={busy} onClose={()=>setReturnOpen(false)} onConfirm={note=>void returnRows(returnTargets,note)}/>
</>;
}
function mapLoadError(e:unknown,name:string,translateError:(code:string|undefined,fallback:string,vars?:Record<string,string|number>)=>string,t:(k:string,vars?:Record<string,string|number>)=>string){
 if(e instanceof ApiError){
  const code=e.code||(e.status===404?'NOT_FOUND':e.status===403?'FORBIDDEN':e.status===409?'CONFLICT':undefined);
  if(/failed to fetch|networkerror|load failed/i.test(e.message))return t('errors.loadFailed',{name});
  return translateError(code,e.message);
 }
 const raw=message(e);
 if(/failed to fetch|networkerror|load failed/i.test(raw))return t('errors.loadFailed',{name});
 return translateError(undefined,raw);
}
function initialValues(resource:ResourceKey,row?:Row){
 const d:Record<string,any>={};for(const f of resources[resource].fields){const v=row?.[f.key];d[f.key]=v!==undefined&&v!==null?(f.type==='number'||f.type==='money'?Number(v):v):f.initial??(f.type==='date'&&f.required?today():f.type==='checkbox'?false:'');}return d;
}
function inputField(resource:ResourceKey,f:Field,values:Record<string,any>,options:Options,change:(key:string,v:any)=>void,disabled:boolean,locale:Locale,t:(k:string,vars?:Record<string,string|number>)=>string,fmt:Pick<ValueFmt,'yes'|'no'|'date'>){
 const lbl=fieldLabel(resource,f.key,f.label,locale);
 const inputId='f-'+f.key;const common={id:inputId,disabled,'aria-required':!!f.required&&!disabled};
 if(f.type==='checkbox')return <label className="checkbox-field" htmlFor={inputId}><input id={inputId} type="checkbox" checked={!!values[f.key]} disabled={disabled} onChange={e=>change(f.key,e.target.checked)}/><span>{lbl}</span></label>;
 if(f.type==='select'&&(f.choices?.length??0)<=3){
  return <div className="field"><span>{lbl}{f.required&&!disabled&&<span className="required"> *</span>}</span><div className="segmented" role="group" aria-label={lbl}>{(f.choices??[]).map(c=><button type="button" key={c} className={values[f.key]===c?'active':''} disabled={disabled} onClick={()=>change(f.key,c)}>{statusLabel(c,locale)}</button>)}</div></div>;
 }
 const inputMode=f.type==='number'||f.type==='money'?'decimal':f.key==='phone'?'tel':undefined;
 const type=f.type==='number'||f.type==='money'?'text':f.type==='date'?'date':f.type==='email'?'email':f.key==='phone'?'tel':'text';
 return <div className={'field '+(f.type==='textarea'?'wide':'')}><label htmlFor={inputId}>{lbl}{f.required&&!disabled&&<span className="required"> *</span>}</label>
 {f.type==='select'||f.type==='reference'?<select {...common} value={values[f.key]} onChange={e=>change(f.key,e.target.value)}><option value="">{t('common.select')}</option>{(f.type==='select'?(f.choices??[]).map(x=>({id:x,label:statusLabel(x,locale)})):options[f.key]??[]).map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select>
 :f.type==='textarea'?<textarea {...common} rows={4} value={values[f.key]} onChange={e=>change(f.key,e.target.value)}/>
 :(f.type==='number'||f.type==='money')&&(f.key==='hours'||f.key==='quantity')?<div className="stepper"><button type="button" aria-label={t('common.decrease')} disabled={disabled} onClick={()=>{const cur=parseLocaleNumber(values[f.key],locale)??0;change(f.key,Math.max(0,cur-(f.key==='hours'?0.5:1)));}}>−</button><input {...common} inputMode="decimal" value={values[f.key]===null||values[f.key]===undefined?'':values[f.key]} onChange={e=>change(f.key,e.target.value)}/><button type="button" aria-label={t('common.increase')} disabled={disabled} onClick={()=>{const cur=parseLocaleNumber(values[f.key],locale)??0;change(f.key,cur+(f.key==='hours'?0.5:1));}}>+</button></div>
 :<input {...common} value={values[f.key]} type={type} inputMode={inputMode} autoComplete={f.type==='email'?'username':f.key==='phone'?'tel':undefined} min={f.min} max={f.max} step={f.type==='number'||f.type==='money'?10**-(f.precision??2):undefined} onChange={e=>change(f.key,e.target.value)}/>}
 {f.type==='date'&&values[f.key]&&<span className="date-hint">{fmt.date(String(values[f.key]))}</span>}</div>;
}
function ReadOnlyFields({resource,values,options,locale,fmt}:{resource:ResourceKey;values:Record<string,any>;options:Options;locale:Locale;fmt:ValueFmt}){
 const def=resources[resource];
 return <dl className="readout">{def.fields.filter(f=>!(resource==='timesheets'&&((values.payMode==='HOURLY'&&['quantity','rateId'].includes(f.key))||(values.payMode==='PIECEWORK'&&f.key==='hours')))).map(f=>{
  const lbl=fieldLabel(resource,f.key,f.label,locale);
  const raw=values[f.key];
  let display='—';
  if(raw!==null&&raw!==undefined&&raw!==''){
   if(f.ref)display=options[f.key]?.find(x=>x.id===raw)?.label??String(raw);
   else if(f.type==='money'||f.key==='amountCents')display=f.key==='amountCents'?fmt.cad(Number(raw)):fmt.cad(Math.round(Number(raw)*100));
   else if(f.type==='date')display=fmt.date(String(raw));
   else if(f.type==='checkbox')display=raw?fmt.yes:fmt.no;
   else if(f.type==='select')display=statusLabel(String(raw),locale);
   else display=String(raw);
  }
  return <div key={f.key}><dt>{lbl}</dt><dd>{display}</dd></div>;
 })}</dl>;
}
const photoResources=new Set(['safety','incidents','documents','purchase-orders','progress','daily-logs','change-orders']);
type CoLine={description:string;quantity:number|string;unit:string;unitCost:number|string;unitPrice:number|string;costCodeId?:string|null};
const emptyLine=():CoLine=>({description:'',quantity:1,unit:'each',unitCost:0,unitPrice:0,costCodeId:''});
export function RecordEditor({resource,id,actor}:{resource:ResourceKey;id:string|null;actor:Actor}){
 const {t,locale,intl,formatCad,formatDate,formatNumber,translateError}=useI18n();
 const fmt:ValueFmt={cad:formatCad,date:v=>formatDate(v),number:n=>formatNumber(n,{maximumFractionDigits:4}),yes:t('yes'),no:t('no'),unavailable:t('unavailable')};
 const def=resources[resource];
 const singular=resourceSingularKey(resource,t);
 const listTitle=resourceTitleKey(resource,t);const router=useRouter();const [row,setRow]=useState<Row|null>(null);const [options,setOptions]=useState<Options>({});const [values,setValues]=useState(()=>initialValues(resource));const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const [decision,setDecision]=useState('');const [received,setReceived]=useState('');const [file,setFile]=useState<File|null>(null);const [photo,setPhoto]=useState<File|null>(null);const [photoUrl,setPhotoUrl]=useState('');const [draftNote,setDraftNote]=useState('');const [history,setHistory]=useState<any[]>([]);const [returnOpen,setReturnOpen]=useState(false);const [closeSig,setCloseSig]=useState('');const [reopenOpen,setReopenOpen]=useState(false);const [voidOpen,setVoidOpen]=useState(false);const [deleteOpen,setDeleteOpen]=useState(false);const [lines,setLines]=useState<CoLine[]>([emptyLine()]);const [contract,setContract]=useState<any>(null);const [online,setOnline]=useState(typeof navigator==='undefined'?true:navigator.onLine);
 useEffect(()=>{const on=()=>setOnline(true);const off=()=>setOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);};},[]);
 useEffect(()=>{let active=true;setLoading(true);setError('');Promise.all([id?api<Row>('/records/'+resource+'/'+id):Promise.resolve(null),api<Options>('/records/'+resource+'/options'),id?api<any[]>('/records/'+resource+'/'+id+'/history').catch(()=>[]):Promise.resolve([])]).then(async ([r,o,h])=>{if(!active)return;setRow(r);setOptions(o);setHistory(h);const initial=initialValues(resource,r??undefined);if(actor.role==='WORKER'&&actor.workerId&&'workerId' in initial)initial.workerId=actor.workerId;if(!id){const draft=await getDraft(resource+':new').catch(()=>undefined);if(draft?.payload)Object.assign(initial,draft.payload);}setValues(initial);if(r?.supervisorSignature)setCloseSig(String(r.supervisorSignature));if(resource==='change-orders'){const existing=Array.isArray(r?.lines)?r!.lines as CoLine[]:[];setLines(existing.length?existing.map(l=>({description:l.description,quantity:l.quantity,unit:l.unit,unitCost:l.unitCost,unitPrice:l.unitPrice,costCodeId:l.costCodeId??''})):[emptyLine()]);}if(resource==='projects'&&r?.id&&actor.role!=='WORKER'){api<any>('/records/projects/'+r.id+'/contract').then(c=>active&&setContract(c)).catch(()=>{});}if(resource==='change-orders'&&r?.projectId&&actor.role!=='WORKER'){api<any>('/records/projects/'+r.projectId+'/contract').then(c=>active&&setContract(c)).catch(()=>{});}}).catch(e=>active&&setError(mapLoadError(e,resourceSingularKey(resource,t),translateError,t))).finally(()=>active&&setLoading(false));return()=>{active=false}},[resource,id,actor.role,actor.workerId,translateError,t]);
 useEffect(()=>{if(!photo){setPhotoUrl('');return;}const url=URL.createObjectURL(photo);setPhotoUrl(url);return ()=>URL.revokeObjectURL(url);},[photo]);
 useEffect(()=>{
  if(resource!=='change-orders'||actor.role==='WORKER')return;
  const projectId=String(values.projectId||row?.projectId||'');
  if(!projectId)return;
  api<{items:Row[]}>('/records/cost-codes?limit=200').then(r=>{
   const opts=r.items.filter(c=>String(c.projectId)===projectId).map(c=>({id:String(c.id),label:String(c.code)+' — '+String(c.description)}));
   setOptions(o=>({...o,costCodeId:opts}));
  }).catch(()=>{});
 },[resource,values.projectId,row?.projectId,actor.role]);
 const worker=actor.role==='WORKER';
 const editable=id?!!row&&(!['timesheets','safety','purchase-orders','daily-logs','change-orders'].includes(resource)||['DRAFT','RETURNED'].includes(row.status))&&(!worker||def.worker==='create'||def.worker==='project'||(['tasks','work-orders'].includes(resource)&&['OPEN','IN_PROGRESS'].includes(row.status))):!worker||def.worker==='create'||def.worker==='project'||(resource==='change-orders'&&!worker);
 const locked=(f:Field)=>!editable||(worker&&f.key==='workerId')||(resource==='timesheets'&&f.key==='rate'&&(worker||values.payMode==='PIECEWORK'))||(resource==='purchase-orders'&&f.key==='receivedQty'&&!id)||(worker&&!!id&&['tasks','work-orders'].includes(resource)&&!['notes','completedQty'].includes(f.key))||(resource==='daily-logs'&&f.key==='supervisorSignature'&&worker);
 const isVisible=(f:Field)=>!(worker&&resource==='projects'&&f.key==='contractValue')&&!(resource==='timesheets'&&((values.payMode==='HOURLY'&&['quantity','rateId'].includes(f.key))||(values.payMode==='PIECEWORK'&&f.key==='hours')))&&!(resource==='purchase-orders'&&!id&&f.key==='receivedQty');
 const change=(key:string,v:any)=>{setValues(x=>{const next={...x,[key]:v};void saveDraft((id??'new')+':'+resource,resource,next).then(()=>setDraftNote(t('draft.local')+' · '+new Date().toLocaleTimeString(intl,{hour:'2-digit',minute:'2-digit'})));return next;});};
 async function save(e?:FormEvent){e?.preventDefault();setSaving(true);setError('');setSuccess('');
  try{
   if(resource==='change-orders'&&!navigator.onLine){throw Error(t('co.offline'));}
   let data:Record<string,any>={};
   if(resource==='timesheets'){
    data=buildTimesheetCreatePayload(values,worker,locale,{projectRequired:t('validation.projectRequired'),workerRequired:t('validation.workerRequired'),workDateRequired:t('validation.workDateRequired'),hoursRequired:t('validation.hoursRequired'),rateRequired:t('validation.rateRequired'),quantityRequired:t('validation.quantityRequired'),rateIdRequired:t('validation.rateIdRequired'),invalidNumber:t('validation.number'),hoursPositive:t('validation.hoursPositive'),quantityPositive:t('validation.quantityPositive')});
    if(id){for(const f of def.fields){if(locked(f))delete data[f.key];}}
   }else if(resource==='purchase-orders'&&!id){
    data=buildPurchaseOrderCreatePayload(values,locale,{invalidNumber:t('validation.number')});
    for(const f of def.fields){
      if(f.key==='receivedQty'||f.key==='quantity'||f.key==='unitCost')continue;
      if(!isVisible(f)&&f.key!=='receivedQty')continue;
      let v=values[f.key];if(v==='')v=null;
      if(v===null&&f.required&&isVisible(f))throw Error(t('validation.required',{field:fieldLabel(resource,f.key,f.label,locale)}));
      if(isVisible(f))data[f.key]=v;
    }
   }else{
    for(const f of def.fields){if(id&&locked(f))continue;if(!isVisible(f)&&f.key==='receivedQty')continue;let v=values[f.key];if(v==='')v=null;if((f.type==='number'||f.type==='money')&&v!==null&&v!==undefined&&v!==''){const n=parseLocaleNumber(v,locale);if(n===null)throw Error(t('validation.number'));v=n;}if(v===null&&f.required&&isVisible(f))throw Error(t('validation.required',{field:fieldLabel(resource,f.key,f.label,locale)}));if(isVisible(f)||(id&&data))data[f.key]=v;}
   }
   if(resource==='change-orders'){
    data.lines=lines.map((l,i)=>{const quantity=parseLocaleNumber(l.quantity,locale);const unitCost=parseLocaleNumber(l.unitCost,locale);const unitPrice=parseLocaleNumber(l.unitPrice,locale);if(quantity===null||unitCost===null||unitPrice===null)throw Error(t('validation.number'));return {description:String(l.description||'').trim(),quantity,unit:String(l.unit||'each'),unitCost,unitPrice,costCodeId:l.costCodeId?String(l.costCodeId):null};});
   }
   if(!navigator.onLine&&!id&&(resource==='timesheets'||resource==='safety'||resource==='daily-logs')){
    const attachment=photo?{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',blob:photo}:undefined;
    await queueCreate(resource as 'timesheets'|'safety'|'daily-logs',data,(resource==='safety'||resource==='daily-logs')?attachment:undefined);
    setSuccess(t('sync.pending'));
    router.push('/'+resource);return;
   }
   const saved=id?await patch('/records/'+resource+'/'+id,{data,version:row!.version}):await post('/records/'+resource,{data});
   if(!id&&photo&&photoResources.has(resource)){
    const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(photo)});
    if(resource==='documents')await post('/records/documents/'+saved.id+'/attachment',{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',base64,version:saved.version});
    else if(resource==='daily-logs')await post('/records/daily-logs/'+saved.id+'/photo',{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',base64,version:saved.version,caption:data.photoCaption||''});
    else if(resource==='change-orders')await post('/records/change-orders/'+saved.id+'/attachment',{fileName:photo.name||'file.jpg',mimeType:photo.type||'image/jpeg',base64,version:saved.version});
    else {
     const doc=await post('/records/documents',{data:{projectId:data.projectId||saved.projectId,workerId:data.workerId||actor.workerId,name:(def.singular)+' photo',kind:'Photo'}});
     await post('/records/documents/'+doc.id+'/attachment',{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',base64,version:doc.version});
    }
   }
   if(!id){router.push('/'+resource+'/'+saved.id);return;}
   setRow(saved);setValues(initialValues(resource,saved));if(resource==='change-orders'&&Array.isArray(saved.lines))setLines(saved.lines.map((l:any)=>({description:l.description,quantity:l.quantity,unit:l.unit,unitCost:l.unitCost,unitPrice:l.unitPrice,costCodeId:l.costCodeId??''})));setSuccess(t('action.saved'));
  }catch(e){
   if(!navigator.onLine&&!id&&(resource==='timesheets'||resource==='safety'||resource==='daily-logs')){
    try{
     const attachment=photo?{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',blob:photo}:undefined;
     const payload=resource==='timesheets'?buildTimesheetCreatePayload(values,worker,locale,{projectRequired:t('validation.projectRequired'),workerRequired:t('validation.workerRequired'),workDateRequired:t('validation.workDateRequired'),hoursRequired:t('validation.hoursRequired'),rateRequired:t('validation.rateRequired'),quantityRequired:t('validation.quantityRequired'),rateIdRequired:t('validation.rateIdRequired'),invalidNumber:t('validation.number')}):(()=>{const d:Record<string,any>={};for(const f of def.fields){if(!isVisible(f))continue;let v=values[f.key];if(v==='')v=null;d[f.key]=v;}return d;})();
     await queueCreate(resource as 'timesheets'|'safety'|'daily-logs',payload,(resource==='safety'||resource==='daily-logs')?attachment:undefined);
     setSuccess(t('sync.pending'));router.push('/'+resource);return;
    }catch{}
   }
   setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e));
  }finally{setSaving(false);}
 }
 async function applyStatus(status:string,note?:string){
  if(!row)return;setSaving(true);setError('');setSuccess('');
  try{
   const payload:Record<string,any>={version:row.version,status,note:note||undefined};
   if(['PART_RECEIVED','RECEIVED'].includes(status)){const n=parseReceivedQty(received,locale);if(n===null)throw Error(t('validation.number'));payload.receivedQty=n;}
   if(resource==='daily-logs'&&status==='CLOSED')payload.supervisorSignature=closeSig||values.supervisorSignature;
   const updated=await post('/records/'+resource+'/'+row.id+'/transition',payload);
   setRow(updated);setValues(initialValues(resource,updated));setDecision('');setReceived('');setReturnOpen(false);setReopenOpen(false);setVoidOpen(false);setSuccess(t('action.statusUpdated'));
   const h=await api<any[]>('/records/'+resource+'/'+row.id+'/history').catch(()=>[]);setHistory(h);
   if(resource==='change-orders'&&updated.projectId){
    api<any>('/records/projects/'+updated.projectId+'/contract').then(setContract).catch(()=>{});
   }
  }catch(e){setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e))}finally{setSaving(false)}
 }
 async function fetchWeather(){
  if(!values.projectId){setError(t('editor.selectProject'));return;}
  setSaving(true);setError('');
  try{
   const wx=await api<{ok:boolean;summary:string|null;tempC:number|null;notes:string|null;error?:string}>('/records/daily-logs/weather?projectId='+values.projectId);
   if(wx.ok){change('weatherSource','OPEN_METEO');change('weatherSummary',wx.summary??'');change('weatherTempC',wx.tempC??'');if(wx.notes)change('weatherNotes',wx.notes);setSuccess(t('daily.weatherFetch'));}
   else {change('weatherSource','MANUAL');setError(t('daily.weatherUnavailable'));}
  }catch{change('weatherSource','MANUAL');setError(t('daily.weatherOffline'));}
  finally{setSaving(false);}
 }
 async function refreshLabour(){
  if(!row)return;setSaving(true);setError('');
  try{const updated=await post('/records/daily-logs/'+row.id+'/refresh-labour',{});setRow(updated);setSuccess(t('daily.refreshLabour'));}
  catch(e){setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e))}finally{setSaving(false)}
 }
 async function upload(){if(!file||!row)return;if(file.size>5*1024*1024){setError(t('editor.fileMax'));return;}setSaving(true);setError('');try{
  const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file)});
  const saved=await post('/records/documents/'+row.id+'/attachment',{fileName:file.name,mimeType:file.type,base64,version:row.version});setRow(saved);setFile(null);setSuccess(t('editor.attachmentSaved'));
 }catch(e){setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e))}finally{setSaving(false)}}
 async function removeCostCode(){
  if(!row||resource!=='cost-codes')return;
  setSaving(true);setError('');
  try{
   await del('/records/cost-codes/'+row.id);
   setDeleteOpen(false);
   setSuccess(t('action.deleted'));
   router.push('/cost-codes');
  }catch(e){setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e));setDeleteOpen(false);}
  finally{setSaving(false);}
 }
 if(loading)return <Loading/>;
 const transitions=row&&def.transitions?.[row.status]?.filter(next=>mayTransition(resource,row.status,next,actor.role))||[];
 const canApprove=transitions.includes('APPROVED');
 const canReturn=transitions.includes('RETURNED')||transitions.includes('REJECTED');
 const canVoid=transitions.includes('VOID');
 const canClose=transitions.includes('CLOSED');
 const canReopen=transitions.includes('DRAFT')&&row?.status==='CLOSED';
 const otherTransitions=transitions.filter(s=>{
  if(['APPROVED','RETURNED','REJECTED','VOID','CLOSED'].includes(s))return false;
  if(s==='DRAFT'&&row?.status==='CLOSED')return false;
  return true;
 });
 const title=id?(row?.name??(resource==='purchase-orders'&&row?.poNumber?('PO-'+String(row.poNumber).padStart(4,'0')):resource==='change-orders'&&row?(typeof row.coNumber==='number'?('CO-'+String(row.coNumber).padStart(3,'0')+' · '+String(row.title||'')):String(row.title||t('editor.changeOrderDefault'))):resource==='daily-logs'&&row?t('editor.dailyLogTitle',{date:formatDate(String(row.workDate))}):resourcePhrase(resource,'details',t,()=>t('editor.recordDetails',{name:singular})))):resourcePhrase(resource,'new',t,()=>t('editor.new',{name:singular}));
 const backLabel=t('editor.backTo',{name:listTitle});
 const saveLabel=saving?t('editor.saving'):id?t('editor.saveChanges'):resourcePhrase(resource,'create',t,()=>t('editor.create',{name:singular}));
 const stickySaveLabel=saving?t('editor.saving'):id?t('editor.save'):t('editor.createShort');
 const readOnlyMode=!!id&&!editable;
 const labour=Array.isArray(row?.labourSnapshot)?row!.labourSnapshot as {workerName:string;trade:string;hours:number;quantity:number;payMode:string;status:string}[]:[];
 const photos=Array.isArray(row?.photos)?row!.photos as {documentId:string;fileName?:string;caption?:string}[]:[];
 const attachments=Array.isArray(row?.attachments)?row!.attachments as {documentId:string;fileName?:string;caption?:string}[]:[];
 return <><Link href={'/'+resource} className="back-link"><ArrowLeft size={17}/> {backLabel}</Link><PageHeader title={title} description={id?t('editor.reviewDesc'):resourceDescriptionKey(resource,t)} action={row?.status&&<Badge value={row.status}/>}/>
 {editable&&<p className="required-legend">{t('required')}</p>}
 {resource==='change-orders'&&!online&&<div className="cache-banner" role="status">{t('co.offline')}</div>}
 <ErrorBox error={error}/>{success&&<div role="status" className="success"><CheckCircle2 size={18}/>{success}</div>}{draftNote&&<p className="muted">{draftNote}</p>}{id&&!row&&error?<Card title={t('errors.pageNotFound')}><p className="muted">{error}</p><Button asChild variant="outline"><Link href={'/'+resource}>{t('editor.backTo',{name:listTitle})}</Link></Button></Card>:null}{(id&&!row)?null:<div className="editor-layout"><Card title={t('editor.details')} className="editor-card">{readOnlyMode?<ReadOnlyFields resource={resource} values={values} options={options} locale={locale} fmt={fmt}/>:<form noValidate onSubmit={save}><div className="fields">{def.fields.filter(isVisible).map(f=><div key={f.key} className={f.type==='textarea'||f.type==='checkbox'?'wide':''}>{inputField(resource,f,values,options,change,locked(f),locale,t,fmt)}</div>)}
 {resource==='daily-logs'&&editable&&<div className="field wide"><Button type="button" variant="outline" disabled={saving||!values.projectId} onClick={()=>void fetchWeather()}>{t('daily.weatherFetch')}</Button></div>}
 {resource==='change-orders'&&editable&&<div className="field wide"><span>{t('co.lines')}</span>{lines.map((line,idx)=><div key={idx} className="fields" style={{marginTop:8,borderTop:'1px solid var(--border, #ddd)',paddingTop:8}}>
  <div className="field wide"><label>{t('co.lineDescription')}<input value={line.description} onChange={e=>setLines(xs=>xs.map((l,i)=>i===idx?{...l,description:e.target.value}:l))}/></label></div>
  <div className="field"><label>{t('co.qty')}<input type="text" inputMode="decimal" value={line.quantity} onChange={e=>setLines(xs=>xs.map((l,i)=>i===idx?{...l,quantity:e.target.value}:l))}/></label></div>
  <div className="field"><label>{t('co.unit')}<input value={line.unit} onChange={e=>setLines(xs=>xs.map((l,i)=>i===idx?{...l,unit:e.target.value}:l))}/></label></div>
  <div className="field"><label>{t('co.cost')}<input type="text" inputMode="decimal" value={line.unitCost} onChange={e=>setLines(xs=>xs.map((l,i)=>i===idx?{...l,unitCost:e.target.value}:l))}/></label></div>
  <div className="field"><label>{t('co.price')}<input type="text" inputMode="decimal" value={line.unitPrice} onChange={e=>setLines(xs=>xs.map((l,i)=>i===idx?{...l,unitPrice:e.target.value}:l))}/></label></div>
  <div className="field wide"><label>{t('nav.costCodes')}<select value={line.costCodeId??''} onChange={e=>setLines(xs=>xs.map((l,i)=>i===idx?{...l,costCodeId:e.target.value}:l))}><option value="">—</option>{(options.costCodeId??[]).map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label></div>
  {lines.length>1&&<Button type="button" variant="ghost" size="sm" onClick={()=>setLines(xs=>xs.filter((_,i)=>i!==idx))}>{t('co.removeLine')}</Button>}
 </div>)}<Button type="button" variant="outline" size="sm" onClick={()=>setLines(xs=>[...xs,emptyLine()])}>{t('co.addLine')}</Button></div>}
 {(!id||resource==='documents'||((resource==='daily-logs'||resource==='change-orders')&&editable))&&photoResources.has(resource)&&<div className="field wide photo-field"><span>{resource==='change-orders'?t('co.attach'):t('photo.take')}</span><label className="button button-outline button-md photo-button" style={{cursor:'pointer'}}><Camera size={18}/> {resource==='change-orders'?t('co.attach'):t('photo.take')}<input type="file" accept={resource==='change-orders'?'image/*,application/pdf':'image/*'} capture={resource==='change-orders'?undefined:'environment'} hidden onChange={e=>setPhoto(e.target.files?.[0]??null)}/></label>{photoUrl&&<><img className="photo-preview" src={photoUrl} alt={t('editor.photoAlt')}/><Button type="button" variant="ghost" onClick={()=>setPhoto(null)}>{t('photo.remove')}</Button></>}{photo&&!photoUrl&&<p className="muted">{photo.name}</p>}</div>}
 </div>{editable&&<div className="form-footer"><Button variant="outline" asChild><Link href={'/'+resource}>{t('cancel')}</Link></Button><Button disabled={saving||(resource==='change-orders'&&!online)} type="submit">{saveLabel}</Button></div>}</form>}</Card>
 <div className="stack-cards">{resource==='timesheets'&&<Kpi label={t('editor.estimatedGross')} value={row?formatCad(Number(row.amountCents)):(()=>{if(values.payMode!=='HOURLY'||worker||values.hours===''||values.rate==='')return t('editor.calculatedOnSave');const h=parseLocaleNumber(values.hours,locale);const r=parseLocaleNumber(values.rate,locale);if(h===null||r===null||h<=0||r<0)return t('editor.calculatedOnSave');try{return formatCad(calculateCents(h,r));}catch{return t('editor.calculatedOnSave');}})()} detail={t('editor.beforeDeduct')} icon={<RefreshCw size={18}/>}/>}
 {resource==='daily-logs'&&row&&<Card title={t('daily.labour')} className="workflow"><div className="field-actions" style={{marginBottom:8}}>{editable&&<Button size="sm" variant="outline" disabled={saving} onClick={()=>void refreshLabour()}>{t('daily.refreshLabour')}</Button>}{row.id&&<Button size="sm" variant="outline" asChild><a href={'/api/records/daily-logs/'+row.id+'/pdf?locale='+encodeURIComponent(locale)}><Download size={16}/> {t('daily.pdf')}</a></Button>}</div>{labour.length?labour.map((e,i)=><p key={i} className="muted">{e.workerName} · {e.trade} · {e.payMode==='HOURLY'?t('common.hours',{n:formatNumber(e.hours,{maximumFractionDigits:2})}):pluralLabel(locale,'common.units',Number(e.quantity),{n:formatNumber(e.quantity,{maximumFractionDigits:2})})} · {statusLabel(e.status,locale)}</p>):<p className="muted">{t('editor.noLabour')}</p>}</Card>}
 {resource==='daily-logs'&&photos.length>0&&<Card title={t('daily.photos')} className="workflow">{photos.map(p=><p key={p.documentId} className="muted">{p.fileName||'photo'}{p.caption?': '+p.caption:''}</p>)}</Card>}
 {resource==='change-orders'&&row&&<Card title={t('co.lines')} className="workflow"><div className="field-actions" style={{marginBottom:8}}>{row.id&&<Button size="sm" variant="outline" asChild><a href={'/api/records/change-orders/'+row.id+'/pdf?locale='+encodeURIComponent(locale)}><Download size={16}/> {t('co.pdf')}</a></Button>}</div>
  {(Array.isArray(row.lines)?row.lines:[]).map((l:any,i:number)=>{const unit=statusLabel(String(l.unit||'each'),locale);return <p key={i} className="muted">{l.description} · {t('co.lineSummary',{qty:formatNumber(Number(l.quantity),{maximumFractionDigits:4}),unit,cost:formatCad(Math.round(Number(l.unitCost)*100)),price:formatCad(Math.round(Number(l.unitPrice)*100))})}</p>;})}
  <p className="muted">{t('co.costTotal')}: {formatCad(Number(row.costTotalCents||0))} · {t('co.priceTotal')}: {formatCad(Number(row.priceTotalCents||0))} · {Number(row.scheduleImpactDays||0)} d</p>
  {attachments.length>0&&attachments.map(p=><p key={p.documentId} className="muted"><a className="attachment" href={'/api/records/documents/'+p.documentId+'/attachment'}>{p.fileName||'file'}</a>{p.caption?': '+p.caption:''}</p>)}
 </Card>}
 {(resource==='projects'||resource==='change-orders')&&contract&&<Card title={t('co.contract')} className="workflow">
  <p><strong>{t('co.original')}</strong>: {formatCad(contract.originalCents)}</p>
  <p><strong>{t('co.approvedSum')}</strong>: {formatCad(contract.approvedChangeOrdersCents)}</p>
  <p><strong>{t('co.revised')}</strong>: {formatCad(contract.revisedCents)}</p>
  {Array.isArray(contract.history)&&contract.history.length>0&&<><p className="muted" style={{marginTop:12}}>{t('co.history')}</p><ol className="audit-timeline">{contract.history.map((h:any)=><li key={h.id}><div><strong>{h.actorName}</strong> · {statusLabel(String(h.action),locale)} · {formatCad(Number(h.fromCents))} → {formatCad(Number(h.toCents))}</div><small>{new Date(h.createdAt).toLocaleString(intl)}</small>{h.note&&<p className="decision-note">{h.note}</p>}</li>)}</ol></>}
 </Card>}
 {resource==='projects'&&row?.id&&actor.role!=='WORKER'&&<ProjectJobCostSection projectId={String(row.id)}/>}
 {row&&<Card title={t('workflow.title')} className="workflow"><p className="muted">{t('workflow.current')}</p><Badge value={row.status??'ACTIVE'}/>{row.decisionNote&&<p className="decision-note">{row.decisionNote}</p>}{row.approvedAt&&<p className="muted">{t('workflow.approved',{date:formatDate(String(row.approvedAt))})}</p>}{row.signedAt&&<p className="muted">{t('workflow.signed',{date:formatDate(String(row.signedAt))})}</p>}{row.closedAt&&<p className="muted">{row.supervisorSignature?t('workflow.closedWithSig',{date:formatDate(String(row.closedAt)),signature:String(row.supervisorSignature)}):t('workflow.closed',{date:formatDate(String(row.closedAt))})}</p>}
 {(canApprove||canReturn)&&<div className="decision-actions">
  {canApprove&&<Button disabled={saving} onClick={()=>void applyStatus('APPROVED')}>{t('action.approve')}</Button>}
  {canReturn&&<Button variant="outline" disabled={saving} onClick={()=>setReturnOpen(true)}>{resource==='change-orders'?t('co.reject'):t('action.return')}</Button>}
 </div>}
 {canVoid&&<Button variant="outline" disabled={saving} onClick={()=>setVoidOpen(true)}>{t('co.void')}</Button>}
 {canClose&&<div className="other-transition-row"><label>{t('daily.signature')}<input value={closeSig} onChange={e=>setCloseSig(e.target.value)} placeholder={t('editor.supervisorPlaceholder')}/></label><Button disabled={saving||!closeSig.trim()} onClick={()=>void applyStatus('CLOSED')}>{t('daily.close')}</Button></div>}
 {canReopen&&<Button variant="outline" disabled={saving} onClick={()=>setReopenOpen(true)}>{t('daily.reopen')}</Button>}
 {otherTransitions.length>0&&<div className="other-transitions">{otherTransitions.map(status=>{
  const needsQty=['PART_RECEIVED','RECEIVED'].includes(status);
  return <div key={status} className="other-transition-row">{needsQty&&<label>{t('editor.receivedQty')}<input type="text" inputMode="decimal" value={received} onChange={e=>setReceived(e.target.value)} aria-required="true"/></label>}
  <Button variant="outline" disabled={saving||(needsQty&&!received)} onClick={()=>void applyStatus(status)}>{status==='ORDERED'?t('action.markOrdered'):status==='SUBMITTED'?t('action.submit'):statusLabel(status,locale)}</Button></div>;
 })}</div>}
 {resource==='cost-codes'&&actor.role!=='WORKER'&&<div className="decision-actions" style={{marginTop:12}}>
  <p className="muted">{t('jc.deleteHelp')}</p>
  <Button variant="outline" disabled={saving} onClick={()=>setDeleteOpen(true)}>{t('action.delete')}</Button>
 </div>}
 <small>{t('editor.version',{version:row.version,date:formatDate(String(row.updatedAt))})}</small></Card>}
 {row&&history.length>0&&<Card title={t('audit.timeline')} className="workflow"><ol className="audit-timeline">{history.map(ev=><li key={ev.id}><div><strong>{ev.actorName}</strong> · {statusLabel(ev.toStatus,locale)}{ev.fromStatus?` (${statusLabel(ev.fromStatus,locale)} → ${statusLabel(ev.toStatus,locale)})`:''}</div><small>{new Date(ev.createdAt).toLocaleString(intl)}</small>{ev.note&&<p className="decision-note">{ev.note}</p>}</li>)}</ol></Card>}
 {resource==='documents'&&row&&<Card title={t('editor.attachment')} className="workflow">{row.fileName?<a href={'/api/records/documents/'+row.id+'/attachment'} className="attachment"><Download size={18}/>{row.fileName}</a>:<p className="muted">{t('editor.noAttachment')}</p>}<label>{t('editor.chooseFile')}<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" capture="environment" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><Button disabled={!file||saving} onClick={upload}><Upload size={16}/> {t('editor.upload')}</Button></Card>}
 {resource==='safety'&&<Card title={t('editor.safetyReview')} className="workflow"><ClipboardList size={24}/><p>{t('editor.safetyDisclaimer')}</p></Card>}
 </div></div>}
 {editable&&<div className="sticky-form-actions"><Button variant="outline" asChild><Link href={'/'+resource}>{t('cancel')}</Link></Button><Button disabled={saving||(resource==='change-orders'&&!online)} onClick={()=>void save()}>{stickySaveLabel}</Button></div>}
 <ReturnModal open={returnOpen} busy={saving} mode={resource==='change-orders'?'reject':'return'} onClose={()=>setReturnOpen(false)} onConfirm={note=>void applyStatus(resource==='change-orders'?'REJECTED':'RETURNED',note)}/>
 <ReturnModal open={reopenOpen} busy={saving} onClose={()=>setReopenOpen(false)} onConfirm={note=>void applyStatus('DRAFT',note)}/>
 <ReturnModal open={voidOpen} busy={saving} mode="reject" onClose={()=>setVoidOpen(false)} onConfirm={note=>void applyStatus('VOID',note)}/>
 <ConfirmDeleteModal open={deleteOpen} busy={saving} title={t('jc.delete')} body={t('jc.deleteConfirm')} onClose={()=>setDeleteOpen(false)} onConfirm={()=>void removeCostCode()}/>
</>;
}
