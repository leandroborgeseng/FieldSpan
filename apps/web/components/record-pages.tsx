'use client';
import {useEffect,useState,useMemo,type FormEvent} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Search,Plus,ArrowLeft,ChevronRight,Download,Upload,LayoutGrid,List,CheckCircle2,ClipboardList} from 'lucide-react';
import {resources,human,cad,calculateCents,displayDate,mayTransition,type ResourceKey,type Field} from '@fieldspan/domain';
import {api,post,patch,message,today,type Actor,type Row,type Options} from './api';
import {PageHeader,Card,Button,Badge,Loading,Empty,ErrorBox,Kpi} from './ui';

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
export function RecordList({resource,actor,defaultFilter='',defaultBoard=false}:{resource:ResourceKey;actor:Actor;defaultFilter?:string;defaultBoard?:boolean}){
 const def=resources[resource];const [data,setData]=useState<Row[]>([]);const [options,setOptions]=useState<Options>({});const [total,setTotal]=useState(0);const [offset,setOffset]=useState(0);const [filter,setFilter]=useState(defaultFilter);const [search,setSearch]=useState('');const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [board,setBoard]=useState(defaultBoard);
 const size=100;
 useEffect(()=>{let active=true;setLoading(true);setError('');Promise.all([api<{items:Row[];total:number}>('/records/'+resource+'?offset='+offset+'&limit='+size),api<Options>('/records/'+resource+'/options')]).then(([r,o])=>{if(active){setData(r.items);setTotal(r.total);setOptions(o);}}).catch(e=>active&&setError(message(e))).finally(()=>active&&setLoading(false));return ()=>{active=false}},[resource,offset]);
 const visible=useMemo(()=>data.filter(r=>(!filter||r.status===filter)&&(!search||def.columns.some(c=>valueOf(resource,c,r,options).toLowerCase().includes(search.toLowerCase())))),[data,filter,search,def,resource,options]);
 const columns=def.columns.filter(c=>!(actor.role==='WORKER'&&resource==='projects'&&c==='contractValue'));
 const statuses=def.statuses??def.fields.find(f=>f.key==='status')?.choices??[];
 const canCreate=actor.role!=='WORKER'||def.worker==='create';
 return <><PageHeader title={defaultFilter==='SUBMITTED'?'Approval queue':def.title} description={def.description} action={canCreate&&<Button asChild><Link href={'/'+resource+'/new'}><Plus size={18}/> New {def.singular}</Link></Button>}/>
 {resource==='timesheets'&&<div className="subnav"><Link href="/timesheets" className={!defaultFilter?'selected':''}>All timesheets</Link><Link href="/approvals" className={defaultFilter?'selected':''}>Approval queue</Link></div>}
 {resource==='tasks'&&<div className="subnav"><button onClick={()=>setBoard(false)} className={!board?'selected':''}><List size={16}/> List view</button><button onClick={()=>setBoard(true)} className={board?'selected':''}><LayoutGrid size={16}/> Board view</button></div>}
 <Card className="table-panel"><div className="toolbar"><div className="search"><Search size={18}/><input placeholder={'Search '+def.title.toLowerCase()+'…'} aria-label="Search records" value={search} onChange={e=>setSearch(e.target.value)}/></div>{statuses.length>0&&<select aria-label="Filter by status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All statuses</option>{statuses.map(s=><option key={s} value={s}>{human(s)}</option>)}</select>}<span className="record-count">{visible.length} shown · {total} total</span></div>
 {loading?<Loading/>:error?<ErrorBox error={error}/>:visible.length===0?<Empty description={search||filter?'Try a different filter or search.':'Create a record to get started.'}/>:board&&resource==='tasks'?<div className="board">{statuses.map(status=><div className="board-column" key={status}><div className="board-head"><Badge value={status}/><b>{visible.filter(r=>r.status===status).length}</b></div>{visible.filter(r=>r.status===status).map(r=><Link className="task-card" key={r.id} href={'/tasks/'+r.id}><strong>{r.name}</strong><small>{valueOf(resource,'projectId',r,options)}</small><Badge value={r.priority}/><small>Due {valueOf(resource,'dueDate',r,options)}</small></Link>)}</div>)}</div>:<div className="table-scroll"><table><thead><tr>{columns.map(c=><th key={c}>{label(resource,c)}</th>)}<th aria-label="Open record"/></tr></thead><tbody>{visible.map(r=><tr key={r.id}>{columns.map((c,i)=><td key={c}>{c==='status'?<Badge value={r[c]}/>:i===0?<Link className="record-link" href={'/'+resource+'/'+r.id}>{valueOf(resource,c,r,options)}</Link>:valueOf(resource,c,r,options)}</td>)}<td><Link aria-label="Open record" className="row-open" href={'/'+resource+'/'+r.id}><ChevronRight size={19}/></Link></td></tr>)}</tbody></table></div>}
 <div className="pagination"><span>{total?offset+1:0}–{Math.min(offset+size,total)} of {total} records</span><div><Button variant="outline" size="sm" disabled={offset===0||loading} onClick={()=>setOffset(x=>Math.max(0,x-size))}>Previous</Button><Button variant="outline" size="sm" disabled={offset+size>=total||loading} onClick={()=>setOffset(x=>x+size)}>Next</Button></div></div></Card></>;
}
function initialValues(resource:ResourceKey,row?:Row){
 const d:Record<string,any>={};for(const f of resources[resource].fields){const v=row?.[f.key];d[f.key]=v!==undefined&&v!==null?(f.type==='number'||f.type==='money'?Number(v):v):f.initial??(f.type==='date'&&f.required?today():f.type==='checkbox'?false:'');}return d;
}
function inputField(f:Field,values:Record<string,any>,options:Options,change:(key:string,v:any)=>void,disabled:boolean){
 const inputId='f-'+f.key;const common={id:inputId,disabled,required:!!f.required&&!disabled};
 if(f.type==='checkbox')return <label className="checkbox-field" htmlFor={inputId}><input id={inputId} type="checkbox" checked={!!values[f.key]} disabled={disabled} onChange={e=>change(f.key,e.target.checked)}/><span>{f.label}</span></label>;
 return <div className={'field '+(f.type==='textarea'?'wide':'')}><label htmlFor={inputId}>{f.label}{f.required&&<span className="required"> *</span>}</label>
 {f.type==='select'||f.type==='reference'?<select {...common} value={values[f.key]} onChange={e=>change(f.key,e.target.value)}><option value="">Select…</option>{(f.type==='select'?(f.choices??[]).map(x=>({id:x,label:human(x)})):options[f.key]??[]).map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select>:f.type==='textarea'?<textarea {...common} rows={4} value={values[f.key]} onChange={e=>change(f.key,e.target.value)}/>:<input {...common} value={values[f.key]} type={f.type==='number'||f.type==='money'?'number':f.type==='date'?'date':f.type==='email'?'email':'text'} min={f.min} max={f.max} step={f.type==='number'||f.type==='money'?10**-(f.precision??2):undefined} onChange={e=>change(f.key,f.type==='number'||f.type==='money'?e.target.value===''?'':Number(e.target.value):e.target.value)}/>}</div>;
}
export function RecordEditor({resource,id,actor}:{resource:ResourceKey;id:string|null;actor:Actor}){
 const def=resources[resource];const router=useRouter();const [row,setRow]=useState<Row|null>(null);const [options,setOptions]=useState<Options>({});const [values,setValues]=useState(()=>initialValues(resource));const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState('');const [success,setSuccess]=useState('');const [decision,setDecision]=useState('');const [nextStatus,setNextStatus]=useState('');const [received,setReceived]=useState('');const [file,setFile]=useState<File|null>(null);
 useEffect(()=>{let active=true;setLoading(true);setError('');Promise.all([id?api<Row>('/records/'+resource+'/'+id):Promise.resolve(null),api<Options>('/records/'+resource+'/options')]).then(([r,o])=>{if(!active)return;setRow(r);setOptions(o);const initial=initialValues(resource,r??undefined);if(actor.role==='WORKER'&&actor.workerId&&'workerId'in initial)initial.workerId=actor.workerId;setValues(initial);}).catch(e=>active&&setError(message(e))).finally(()=>active&&setLoading(false));return()=>{active=false}},[resource,id,actor.role,actor.workerId]);
 const worker=actor.role==='WORKER';
 const editable=id?!!row&&(!['timesheets','safety','purchase-orders'].includes(resource)||['DRAFT','RETURNED'].includes(row.status))&&(!worker||def.worker==='create'||(['tasks','work-orders'].includes(resource)&&['OPEN','IN_PROGRESS'].includes(row.status))):!worker||def.worker==='create';
 const locked=(f:Field)=>!editable||(worker&&f.key==='workerId')||(resource==='timesheets'&&f.key==='rate'&&(worker||values.payMode==='PIECEWORK'))||(resource==='purchase-orders'&&f.key==='receivedQty')||(worker&&!!id&&['tasks','work-orders'].includes(resource)&&!['notes','completedQty'].includes(f.key));
 const isVisible=(f:Field)=>!(worker&&resource==='projects'&&f.key==='contractValue')&&!(resource==='timesheets'&&((values.payMode==='HOURLY'&&['quantity','rateId'].includes(f.key))||(values.payMode==='PIECEWORK'&&f.key==='hours')));
 const change=(key:string,v:any)=>setValues(x=>({...x,[key]:v}));
 async function save(e:FormEvent){e.preventDefault();setSaving(true);setError('');setSuccess('');
  try{
   const data:Record<string,any>={};
   for(const f of def.fields){if(id&&locked(f))continue;let v=values[f.key];if(resource==='timesheets'&&f.key==='hours'&&values.payMode==='PIECEWORK')v=0;if(resource==='timesheets'&&f.key==='quantity'&&values.payMode==='HOURLY')v=0;if(resource==='timesheets'&&f.key==='rateId'&&values.payMode==='HOURLY')v=null;if(resource==='timesheets'&&f.key==='rate'&&(worker||values.payMode==='PIECEWORK'))v=0;if(v==='')v=null;if(v===null&&f.required)throw Error(f.label+' is required.');data[f.key]=v;}
   const saved=id?await patch('/records/'+resource+'/'+id,{data,version:row!.version}):await post('/records/'+resource,{data});
   if(!id){router.push('/'+resource+'/'+saved.id);return;}
   setRow(saved);setValues(initialValues(resource,saved));setSuccess('Record saved.');
  }catch(e){setError(message(e));}finally{setSaving(false);}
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
 const title=id?(row?.name??def.singular[0].toUpperCase()+def.singular.slice(1)+' details'):'New '+def.singular;
 return <><Link href={'/'+resource} className="back-link"><ArrowLeft size={17}/> Back to {def.title.toLowerCase()}</Link><PageHeader title={title} description={id?'Review the record and manage its workflow.':def.description} action={row?.status&&<Badge value={row.status}/>}/>
 <ErrorBox error={error}/>{success&&<div role="status" className="success"><CheckCircle2 size={18}/>{success}</div>}{(id&&!row)?null:<div className="editor-layout"><Card title="Record details" className="editor-card"><form onSubmit={save}><div className="fields">{def.fields.filter(isVisible).map(f=><div key={f.key} className={f.type==='textarea'||f.type==='checkbox'?'wide':''}>{inputField(f,values,options,change,locked(f))}</div>)}</div>{editable&&<div className="form-footer"><Button variant="outline" asChild><Link href={'/'+resource}>Cancel</Link></Button><Button disabled={saving} type="submit">{saving?'Saving…':id?'Save changes':'Create '+def.singular}</Button></div>}</form></Card>
 <div className="stack-cards">{resource==='timesheets'&&<Kpi label="Estimated gross (CAD)" value={row?cad(Number(row.amountCents)):values.payMode==='HOURLY'&&!worker?cad(calculateCents(Number(values.hours||0),Number(values.rate||0))):'Calculated on save'} detail="Before deductions and statutory adjustments."/>}
 {row&&<Card title="Workflow" className="workflow"><p className="muted">Current status</p><Badge value={row.status??'ACTIVE'}/>{row.decisionNote&&<p className="decision-note">{row.decisionNote}</p>}{row.approvedAt&&<p className="muted">Approved {displayDate(row.approvedAt)}</p>}{row.signedAt&&<p className="muted">Signed {displayDate(row.signedAt)}</p>}{transitions.length>0&&<><label htmlFor="transition">Next action</label><select id="transition" value={nextStatus} onChange={e=>setNextStatus(e.target.value)}><option value="">Select action…</option>{transitions.map(t=><option key={t} value={t}>{human(t)}</option>)}</select>{['PART_RECEIVED','RECEIVED'].includes(nextStatus)&&<label>Cumulative received quantity<input type="number" min={0} max={Number(row.quantity)} step=".01" value={received} onChange={e=>setReceived(e.target.value)}/></label>}<label htmlFor="decision">Decision note {nextStatus==='RETURNED'?'(required)':''}</label><textarea id="decision" rows={3} value={decision} onChange={e=>setDecision(e.target.value)}/><Button disabled={saving||!nextStatus||nextStatus==='RETURNED'&&!decision.trim()} onClick={transition}>Apply action</Button></>}<small>Record version {row.version} · {displayDate(row.updatedAt)}</small></Card>}
 {resource==='documents'&&row&&<Card title="Attachment" className="workflow">{row.fileName?<a href={'/api/records/documents/'+row.id+'/attachment'} className="attachment"><Download size={18}/>{row.fileName}</a>:<p className="muted">No attachment.</p>}<label>Choose PDF or image<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><Button disabled={!file||saving} onClick={upload}><Upload size={16}/> Upload (5 MB max)</Button></Card>}
 {resource==='safety'&&<Card title="Safety review" className="workflow"><ClipboardList size={24}/><p>Use your site-specific assessment and confirm controls with the responsible supervisor. Saving a record is not a certification of safety compliance.</p></Card>}
 </div></div>}</>;
}
