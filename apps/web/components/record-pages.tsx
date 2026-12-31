'use client';
import {useEffect,useState,useMemo,type FormEvent} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Search,Plus,ArrowLeft,Download,Upload,LayoutGrid,List,CheckCircle2,ClipboardList,Camera,RefreshCw} from 'lucide-react';
import {resources,human,cad,calculateCents,displayDate,mayTransition,type ResourceKey,type Field} from '@fieldspan/domain';
import {api,post,patch,message,today,type Actor,type Row,type Options} from './api';
import {PageHeader,Card,Button,Badge,Loading,Empty,ErrorBox,Kpi} from './ui';
import {MobileCardList,MobileBoard} from './mobile-cards';
import {useI18n} from './i18n';
import {queueCreate,rememberList,offlineList} from './offline/sync';
import {saveDraft,getDraft} from './offline/db';
import {buildTimesheetCreatePayload} from './timesheet-payload';

const label=(key:ResourceKey,c:string)=>c==='amountCents'?'Amount (CAD)':c==='createdAt'?'Created':c==='status'?'Status':resources[key].fields.find(f=>f.key===c)?.label??human(c);
function valueOf(key:ResourceKey,col:string,row:Row,options:Options){
 const value=row[col];const field=resources[key].fields.find(f=>f.key===col);
 if(value===null||value===undefined||value==='')return '—';
 if(field?.ref)return options[col]?.find(x=>x.id===value)?.label??'Unavailable / archived';
 if(col==='amountCents')return cad(Number(value));
 if(field?.type==='money')return field.precision===4?'$'+Number(value).toFixed(4):cad(Math.round(Number(value)*100));
 if(field?.type==='date'||col==='createdAt')return displayDate(String(value));
 if(typeof value==='boolean')return value?'Yes':'No';
 if(field?.type==='number')return Number(value).toLocaleString('en-CA',{maximumFractionDigits:4});
 if(field?.type==='select')return human(value);
 return String(value);
}
function longDate(value:string){
 try{return new Date(value.length===10?value+'T12:00:00Z':value).toLocaleDateString('en-CA',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});}
 catch{return displayDate(value);}
}
const emptyCopy=(resource:ResourceKey,t:(k:string)=>string)=>{
 if(resource==='timesheets')return t('empty.timesheets');
 if(resource==='tasks')return t('empty.tasks');
 if(resource==='safety')return t('empty.safety');
 return t('empty.generic');
};
export function RecordList({resource,actor,defaultFilter='',defaultBoard=false}:{resource:ResourceKey;actor:Actor;defaultFilter?:string;defaultBoard?:boolean}){
 const {t}=useI18n();
 const def=resources[resource];const [data,setData]=useState<Row[]>([]);const [options,setOptions]=useState<Options>({});const [total,setTotal]=useState(0);const [offset,setOffset]=useState(0);const [filter,setFilter]=useState(defaultFilter);const [search,setSearch]=useState('');const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [board,setBoard]=useState(defaultBoard);const [lastUpdated,setLastUpdated]=useState('');
 const size=100;
 useEffect(()=>{let active=true;setLoading(true);setError('');Promise.all([api<{items:Row[];total:number}>('/records/'+resource+'?offset='+offset+'&limit='+size),api<Options>('/records/'+resource+'/options')]).then(([r,o])=>{if(active){setData(r.items);setTotal(r.total);setOptions(o);setLastUpdated(new Date().toLocaleTimeString('en-CA',{hour:'2-digit',minute:'2-digit'}));void rememberList(resource,r);}}).catch(async e=>{if(!active)return;const cached=await offlineList(resource);if(cached?.data&&typeof cached.data==='object'&&cached.data&&'items' in (cached.data as object)){const r=cached.data as {items:Row[];total:number};setData(r.items);setTotal(r.total);setLastUpdated(new Date(cached.updatedAt).toLocaleTimeString('en-CA',{hour:'2-digit',minute:'2-digit'}));setError('');}else setError(message(e));}).finally(()=>active&&setLoading(false));return ()=>{active=false}},[resource,offset]);
 const visible=useMemo(()=>data.filter(r=>(!filter||r.status===filter)&&(!search||def.columns.some(c=>valueOf(resource,c,r,options).toLowerCase().includes(search.toLowerCase())))),[data,filter,search,def,resource,options]);
 const columns=def.columns.filter(c=>!(actor.role==='WORKER'&&resource==='projects'&&c==='contractValue'));
 const statuses=def.statuses??def.fields.find(f=>f.key==='status')?.choices??[];
 const canCreate=actor.role!=='WORKER'||def.worker==='create';
 const title=defaultFilter==='SUBMITTED'?'Approval queue':def.title;
 const description=defaultFilter==='SUBMITTED'?'Timesheets submitted by your crew awaiting your decision.':def.description;
 return <><PageHeader title={title} description={description} action={canCreate&&!(defaultFilter==='SUBMITTED')&&<Button asChild><Link href={'/'+resource+'/new'}><Plus size={18}/> New {def.singular}</Link></Button>}/>
 {resource==='timesheets'&&!defaultFilter&&<div className="subnav"><Link href="/timesheets" className="selected">All</Link><Link href="/weekly">Weekly</Link><Link href="/approvals">Approvals</Link></div>}
 {resource==='timesheets'&&defaultFilter==='SUBMITTED'&&<div className="subnav"><Link href="/timesheets">All</Link><Link href="/approvals" className="selected">Approvals</Link></div>}
 {resource==='tasks'&&<div className="subnav"><button onClick={()=>setBoard(false)} className={!board?'selected':''}><List size={16}/> List view</button><button onClick={()=>setBoard(true)} className={board?'selected':''}><LayoutGrid size={16}/> Board view</button></div>}
 {lastUpdated&&<p className="muted">{t('lastUpdated',{t:lastUpdated})}</p>}
 <Card className="table-panel"><div className="toolbar"><div className="search"><Search size={18}/><input placeholder={'Search '+def.title+'…'} aria-label="Search records" value={search} onChange={e=>setSearch(e.target.value)}/></div>{statuses.length>0&&<select aria-label="Filter by status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All statuses</option>{statuses.map(s=><option key={s} value={s}>{human(s)}</option>)}</select>}<span className="record-count">{visible.length} shown · {total} total</span></div>
 {loading?<Loading/>:error?<ErrorBox error={error}/>:visible.length===0?<Empty title={emptyCopy(resource,t).split('.')[0]} description={search||filter?'Try a different filter or search.':emptyCopy(resource,t)}/>:board&&resource==='tasks'?<>
  <div className="desktop-board board">{statuses.map(status=><div className="board-column" key={status}><div className="board-head"><Badge value={status}/><b>{visible.filter(r=>r.status===status).length}</b></div>{visible.filter(r=>r.status===status).map(r=><Link className="task-card" key={r.id} href={'/tasks/'+r.id}><strong>{r.name}</strong><small>{valueOf(resource,'projectId',r,options)}</small><Badge value={r.priority}/><small>Due {valueOf(resource,'dueDate',r,options)}</small></Link>)}</div>)}</div>
  <MobileBoard rows={visible} statuses={statuses} options={options}/>
 </>:<>
  <div className="desktop-only-table table-scroll" role="region" aria-label={def.title} tabIndex={0}><table><thead><tr>{columns.map(c=><th key={c}>{label(resource,c)}</th>)}<th aria-label="Open"/></tr></thead><tbody>{visible.map(r=><tr key={r.id}>{columns.map((c,i)=><td key={c}>{c==='status'?<Badge value={r[c]}/>:i===0?<Link className="record-link" href={'/'+resource+'/'+r.id}>{valueOf(resource,c,r,options)}</Link>:valueOf(resource,c,r,options)}</td>)}<td><Link aria-label="Open record" className="row-open" href={'/'+resource+'/'+r.id} style={{minWidth:44,minHeight:44,display:'inline-flex',alignItems:'center',justifyContent:'center'}}>Open</Link></td></tr>)}</tbody></table></div>
  <MobileCardList resource={resource} rows={visible} options={options}/>
 </>}
 {(total>size)&&<div className="pagination"><span>{total?offset+1:0}–{Math.min(offset+size,total)} of {total}</span><div><Button variant="outline" size="sm" disabled={offset===0||loading} onClick={()=>setOffset(x=>Math.max(0,x-size))}>Previous</Button><Button variant="outline" size="sm" disabled={offset+size>=total||loading} onClick={()=>setOffset(x=>x+size)}>Next</Button></div></div>}</Card></>;
}
function initialValues(resource:ResourceKey,row?:Row){
 const d:Record<string,any>={};for(const f of resources[resource].fields){const v=row?.[f.key];d[f.key]=v!==undefined&&v!==null?(f.type==='number'||f.type==='money'?Number(v):v):f.initial??(f.type==='date'&&f.required?today():f.type==='checkbox'?false:'');}return d;
}
function inputField(f:Field,values:Record<string,any>,options:Options,change:(key:string,v:any)=>void,disabled:boolean){
 const inputId='f-'+f.key;const common={id:inputId,disabled,required:!!f.required&&!disabled};
 if(f.type==='checkbox')return <label className="checkbox-field" htmlFor={inputId}><input id={inputId} type="checkbox" checked={!!values[f.key]} disabled={disabled} onChange={e=>change(f.key,e.target.checked)}/><span>{f.label}</span></label>;
 if(f.type==='select'&&(f.choices?.length??0)<=3){
  return <div className="field"><span>{f.label}{f.required&&<span className="required"> *</span>}</span><div className="segmented" role="group" aria-label={f.label}>{(f.choices??[]).map(c=><button type="button" key={c} className={values[f.key]===c?'active':''} disabled={disabled} onClick={()=>change(f.key,c)}>{human(c)}</button>)}</div></div>;
 }
 const inputMode=f.type==='number'||f.type==='money'?'decimal':f.key==='phone'?'tel':undefined;
 const type=f.type==='number'||f.type==='money'?'text':f.type==='date'?'date':f.type==='email'?'email':f.key==='phone'?'tel':'text';
 return <div className={'field '+(f.type==='textarea'?'wide':'')}><label htmlFor={inputId}>{f.label}{f.required&&<span className="required"> *</span>}</label>
 {f.type==='select'||f.type==='reference'?<select {...common} value={values[f.key]} onChange={e=>change(f.key,e.target.value)}><option value="">Select…</option>{(f.type==='select'?(f.choices??[]).map(x=>({id:x,label:human(x)})):options[f.key]??[]).map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select>
 :f.type==='textarea'?<textarea {...common} rows={4} value={values[f.key]} onChange={e=>change(f.key,e.target.value)}/>
 :(f.type==='number'||f.type==='money')&&(f.key==='hours'||f.key==='quantity')?<div className="stepper"><button type="button" aria-label="Decrease" disabled={disabled} onClick={()=>change(f.key,Math.max(0,Number(values[f.key]||0)-(f.key==='hours'?0.5:1)))}>−</button><input {...common} inputMode="decimal" value={values[f.key]} onChange={e=>change(f.key,e.target.value===''?'':Number(e.target.value))}/><button type="button" aria-label="Increase" disabled={disabled} onClick={()=>change(f.key,Number(values[f.key]||0)+(f.key==='hours'?0.5:1))}>+</button></div>
 :<input {...common} value={values[f.key]} type={type} inputMode={inputMode} autoComplete={f.type==='email'?'username':f.key==='phone'?'tel':undefined} min={f.min} max={f.max} step={f.type==='number'||f.type==='money'?10**-(f.precision??2):undefined} onChange={e=>change(f.key,f.type==='number'||f.type==='money'?e.target.value===''?'':Number(e.target.value):e.target.value)}/>}
 {f.type==='date'&&values[f.key]&&<span className="date-hint">{longDate(String(values[f.key]))}</span>}</div>;
}
const photoResources=new Set(['safety','incidents','documents','purchase-orders','progress']);
export function RecordEditor({resource,id,actor}:{resource:ResourceKey;id:string|null;actor:Actor}){
 const {t}=useI18n();
 const def=resources[resource];const router=useRouter();const [row,setRow]=useState<Row|null>(null);const [options,setOptions]=useState<Options>({});const [values,setValues]=useState(()=>initialValues(resource));const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const [decision,setDecision]=useState('');const [nextStatus,setNextStatus]=useState('');const [received,setReceived]=useState('');const [file,setFile]=useState<File|null>(null);const [photo,setPhoto]=useState<File|null>(null);const [photoUrl,setPhotoUrl]=useState('');const [draftNote,setDraftNote]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setError('');Promise.all([id?api<Row>('/records/'+resource+'/'+id):Promise.resolve(null),api<Options>('/records/'+resource+'/options')]).then(async ([r,o])=>{if(!active)return;setRow(r);setOptions(o);const initial=initialValues(resource,r??undefined);if(actor.role==='WORKER'&&actor.workerId&&'workerId' in initial)initial.workerId=actor.workerId;if(!id){const draft=await getDraft(resource+':new').catch(()=>undefined);if(draft?.payload)Object.assign(initial,draft.payload);}setValues(initial);}).catch(e=>active&&setError(message(e))).finally(()=>active&&setLoading(false));return()=>{active=false}},[resource,id,actor.role,actor.workerId]);
 useEffect(()=>{if(!photo){setPhotoUrl('');return;}const url=URL.createObjectURL(photo);setPhotoUrl(url);return ()=>URL.revokeObjectURL(url);},[photo]);
 const worker=actor.role==='WORKER';
 const editable=id?!!row&&(!['timesheets','safety','purchase-orders'].includes(resource)||['DRAFT','RETURNED'].includes(row.status))&&(!worker||def.worker==='create'||(['tasks','work-orders'].includes(resource)&&['OPEN','IN_PROGRESS'].includes(row.status))):!worker||def.worker==='create';
 const locked=(f:Field)=>!editable||(worker&&f.key==='workerId')||(resource==='timesheets'&&f.key==='rate'&&(worker||values.payMode==='PIECEWORK'))||(resource==='purchase-orders'&&f.key==='receivedQty'&&!id)||(worker&&!!id&&['tasks','work-orders'].includes(resource)&&!['notes','completedQty'].includes(f.key));
 const isVisible=(f:Field)=>!(worker&&resource==='projects'&&f.key==='contractValue')&&!(resource==='timesheets'&&((values.payMode==='HOURLY'&&['quantity','rateId'].includes(f.key))||(values.payMode==='PIECEWORK'&&f.key==='hours')))&&!(resource==='purchase-orders'&&!id&&f.key==='receivedQty');
 const change=(key:string,v:any)=>{setValues(x=>{const next={...x,[key]:v};void saveDraft((id??'new')+':'+resource,resource,next).then(()=>setDraftNote(t('draft.local')+' · '+new Date().toLocaleTimeString('en-CA',{hour:'2-digit',minute:'2-digit'})));return next;});};
 async function save(e?:FormEvent){e?.preventDefault();setSaving(true);setError('');setSuccess('');
  try{
   let data:Record<string,any>={};
   if(resource==='timesheets'){
    data=buildTimesheetCreatePayload(values,worker);
    if(id){for(const f of def.fields){if(locked(f))delete data[f.key];}}
   }else{
    for(const f of def.fields){if(id&&locked(f))continue;if(!isVisible(f)&&f.key==='receivedQty')continue;let v=values[f.key];if(v==='')v=null;if(v===null&&f.required&&isVisible(f))throw Error(f.label+' is required.');if(isVisible(f)||(id&&data))data[f.key]=v;}
   }
   if(!navigator.onLine&&!id&&(resource==='timesheets'||resource==='safety')){
    const attachment=photo?{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',blob:photo}:undefined;
    await queueCreate(resource,data,resource==='safety'?attachment:undefined);
    setSuccess(t('sync.pending'));
    router.push('/'+resource);return;
   }
   const saved=id?await patch('/records/'+resource+'/'+id,{data,version:row!.version}):await post('/records/'+resource,{data});
   if(!id&&photo&&photoResources.has(resource)){
    const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(photo)});
    if(resource==='documents')await post('/records/documents/'+saved.id+'/attachment',{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',base64,version:saved.version});
    else {
     const doc=await post('/records/documents',{data:{projectId:data.projectId||saved.projectId,workerId:data.workerId||actor.workerId,name:(def.singular)+' photo',kind:'Photo'}});
     await post('/records/documents/'+doc.id+'/attachment',{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',base64,version:doc.version});
    }
   }
   if(!id){router.push('/'+resource+'/'+saved.id);return;}
   setRow(saved);setValues(initialValues(resource,saved));setSuccess('Saved.');
  }catch(e){
   if(!navigator.onLine&&!id&&(resource==='timesheets'||resource==='safety')){
    try{
     const attachment=photo?{fileName:photo.name||'photo.jpg',mimeType:photo.type||'image/jpeg',blob:photo}:undefined;
     const payload=resource==='timesheets'?buildTimesheetCreatePayload(values,worker):(()=>{const d:Record<string,any>={};for(const f of def.fields){if(!isVisible(f))continue;let v=values[f.key];if(v==='')v=null;d[f.key]=v;}return d;})();
     await queueCreate(resource as 'timesheets'|'safety',payload,resource==='safety'?attachment:undefined);
     setSuccess(t('sync.pending'));router.push('/'+resource);return;
    }catch{}
   }
   setError(message(e));
  }finally{setSaving(false);}
 }
 async function transition(){if(!row)return;setSaving(true);setError('');setSuccess('');try{
  const payload:Record<string,any>={version:row.version,status:nextStatus,note:decision||undefined};if(['PART_RECEIVED','RECEIVED'].includes(nextStatus))payload.receivedQty=Number(received);
  const updated=await post('/records/'+resource+'/'+row.id+'/transition',payload);setRow(updated);setValues(initialValues(resource,updated));setNextStatus('');setDecision('');setReceived('');setSuccess('Status updated.');
 }catch(e){setError(message(e))}finally{setSaving(false)}}
 async function upload(){if(!file||!row)return;if(file.size>5*1024*1024){setError('File must be 5 MB or smaller.');return;}setSaving(true);setError('');try{
  const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file)});
  const saved=await post('/records/documents/'+row.id+'/attachment',{fileName:file.name,mimeType:file.type,base64,version:row.version});setRow(saved);setFile(null);setSuccess('Attachment saved.');
 }catch(e){setError(message(e))}finally{setSaving(false)}}
 if(loading)return <Loading/>;
 const transitions=row&&def.transitions?.[row.status]?.filter(t=>mayTransition(resource,row.status,t,actor.role))||[];
 const title=id?(row?.name??(def.singular[0].toUpperCase()+def.singular.slice(1)+' details')):'New '+def.singular;
 const backLabel=resource==='safety'?'Back to daily JHAs':'Back to '+def.title;
 return <><Link href={'/'+resource} className="back-link"><ArrowLeft size={17}/> {backLabel}</Link><PageHeader title={title} description={id?'Review details and manage workflow.':def.description} action={row?.status&&<Badge value={row.status}/>}/>
 <p className="required-legend">{t('required')}</p>
 <ErrorBox error={error}/>{success&&<div role="status" className="success"><CheckCircle2 size={18}/>{success}</div>}{draftNote&&<p className="muted">{draftNote}</p>}{(id&&!row)?null:<div className="editor-layout"><Card title="Details" className="editor-card"><form onSubmit={save}><div className="fields">{def.fields.filter(isVisible).map(f=><div key={f.key} className={f.type==='textarea'||f.type==='checkbox'?'wide':''}>{inputField(f,values,options,change,locked(f))}</div>)}
 {(!id||resource==='documents')&&photoResources.has(resource)&&<div className="field wide photo-field"><span>{t('photo.take')}</span><label className="button button-outline button-md" style={{cursor:'pointer'}}><Camera size={18}/> {t('photo.take')}<input type="file" accept="image/*" capture="environment" hidden onChange={e=>setPhoto(e.target.files?.[0]??null)}/></label>{photoUrl&&<><img className="photo-preview" src={photoUrl} alt="Preview"/><Button type="button" variant="ghost" onClick={()=>setPhoto(null)}>{t('photo.remove')}</Button></>}</div>}
 </div>{editable&&<div className="form-footer"><Button variant="outline" asChild><Link href={'/'+resource}>{t('cancel')}</Link></Button><Button disabled={saving} type="submit">{saving?'Saving…':id?'Save changes':'Create '+def.singular}</Button></div>}</form></Card>
 <div className="stack-cards">{resource==='timesheets'&&<Kpi label="Estimated gross (CAD)" value={row?cad(Number(row.amountCents)):values.payMode==='HOURLY'&&!worker&&values.hours!==''&&values.rate!==''?cad(calculateCents(Number(values.hours||0),Number(values.rate||0))):'Calculated on save'} detail="Before deductions and statutory adjustments." icon={<RefreshCw size={18}/>}/>}
 {row&&<Card title="Workflow" className="workflow"><p className="muted">Current status</p><Badge value={row.status??'ACTIVE'}/>{row.decisionNote&&<p className="decision-note">{row.decisionNote}</p>}{row.approvedAt&&<p className="muted">Approved {displayDate(row.approvedAt)}</p>}{row.signedAt&&<p className="muted">Signed {displayDate(row.signedAt)}</p>}{transitions.length>0&&<><label htmlFor="transition">Next action</label><select id="transition" value={nextStatus} onChange={e=>setNextStatus(e.target.value)}><option value="">Select action…</option>{transitions.map(t=><option key={t} value={t}>{human(t)}</option>)}</select>{['PART_RECEIVED','RECEIVED'].includes(nextStatus)&&<label>Cumulative received quantity<input type="number" inputMode="decimal" min={0} max={Number(row.quantity)} step=".01" value={received} onChange={e=>setReceived(e.target.value)}/></label>}<label htmlFor="decision">Decision note {nextStatus==='RETURNED'?'(required)':''}</label><textarea id="decision" rows={3} value={decision} onChange={e=>setDecision(e.target.value)}/><Button disabled={saving||!nextStatus||nextStatus==='RETURNED'&&!decision.trim()} onClick={transition}>Apply action</Button></>}<small>Version {row.version} · {displayDate(row.updatedAt)}</small></Card>}
 {resource==='documents'&&row&&<Card title="Attachment" className="workflow">{row.fileName?<a href={'/api/records/documents/'+row.id+'/attachment'} className="attachment"><Download size={18}/>{row.fileName}</a>:<p className="muted">No attachment.</p>}<label>Choose PDF or image<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" capture="environment" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><Button disabled={!file||saving} onClick={upload}><Upload size={16}/> Upload (5 MB max)</Button></Card>}
 {resource==='safety'&&<Card title="Safety review" className="workflow"><ClipboardList size={24}/><p>Use your site-specific assessment and confirm controls with the responsible supervisor. Saving is not a certification of safety compliance.</p></Card>}
 </div></div>}
 {editable&&<div className="sticky-form-actions"><Button variant="outline" asChild><Link href={'/'+resource}>{t('cancel')}</Link></Button><Button disabled={saving} onClick={()=>void save()}>{saving?'Saving…':id?'Save':'Create'}</Button></div>}</>;
}
