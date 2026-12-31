'use client';
import Link from 'next/link';
import {ChevronRight,CheckCircle2,Clock3,AlertTriangle,ArrowRight,Pencil} from 'lucide-react';
import {displayDate,type ResourceKey} from '@fieldspan/domain';
import {type Options,type Row} from './api';
import {statusLabel,pluralLabel,useI18n} from './i18n';
import {SyncBadge} from './offline/status';

function StatusBadge({value}:{value:string}){
  const {locale}=useI18n();
  const raw=String(value??'');
  const color=['ACTIVE','APPROVED','COMPLETE','RECEIVED','VALID','LOW','ORDERED','CLOSED'].includes(raw)?'green'
    :['SUBMITTED','IN_PROGRESS','PART_RECEIVED','HIGH','REVIEW','MEDIUM','ON_HOLD'].includes(raw)?'amber'
    :['RETURNED','CANCELLED','EXPIRED','MISSING','INACTIVE'].includes(raw)?'red':'blue';
  const Icon=['APPROVED','COMPLETE','RECEIVED','ACTIVE','CLOSED'].includes(raw)?CheckCircle2
    :['SUBMITTED','IN_PROGRESS','PART_RECEIVED'].includes(raw)?Clock3
    :['RETURNED','CANCELLED','HIGH','EXPIRED'].includes(raw)?AlertTriangle
    :['DRAFT'].includes(raw)?Pencil:ArrowRight;
  return <span className={'badge badge-rich '+color}><Icon size={12}/>{statusLabel(raw,locale)}</span>;
}

function refLabel(options:Options,key:string,id:unknown){
  return options[key]?.find(x=>x.id===id)?.label??'—';
}

function longDate(value:string,locale:string='en'){
  try{
    const tag=locale==='en'?'en-CA':locale;
    return new Date(value.length===10?value+'T12:00:00Z':value).toLocaleDateString(tag,{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  }catch{return displayDate(value);}
}

export function MobileCardList({resource,rows,options,syncMap}:{resource:ResourceKey;rows:Row[];options:Options;syncMap?:Record<string,string>}){
  const {t,locale,formatCad,formatDate,formatNumber}=useI18n();
  return <ul className="mobile-card-list">{rows.map(r=>{
    const href='/'+resource+'/'+r.id;
    const sync=syncMap?.[r.id];
    let title='';let line2='';let line3='';
    if(resource==='timesheets'){
      title=longDate(String(r.workDate),locale)+' · '+refLabel(options,'projectId',r.projectId);
      line2=refLabel(options,'workerId',r.workerId)+' · '+statusLabel(String(r.payMode),locale);
      const hoursLabel=t('common.hours',{n:formatNumber(Number(r.hours),{maximumFractionDigits:2})});
      const unitsLabel=pluralLabel(locale,'common.units',Number(r.quantity),{n:formatNumber(Number(r.quantity),{maximumFractionDigits:2})});
      line3=(r.payMode==='HOURLY'?hoursLabel:unitsLabel)+(r.amountCents!=null?' · '+formatCad(Number(r.amountCents)):'');
    }else if(resource==='tasks'||resource==='work-orders'){
      title=String(r.name);line2=refLabel(options,'projectId',r.projectId)+(r.locationId?' · '+refLabel(options,'locationId',r.locationId):'');
      line3=r.dueDate?t('mobile.due',{date:formatDate(String(r.dueDate))}):'';
      if(r.targetQty!=null)line3+=(line3?' · ':'')+Number(r.completedQty||0)+'/'+Number(r.targetQty);
    }else if(resource==='materials'){
      title=String(r.name);line2=String(r.code)+' · '+statusLabel(String(r.unit),locale);line3=formatCad(Math.round(Number(r.unitCost)*100));
    }else if(resource==='purchase-orders'){
      title=refLabel(options,'supplierId',r.supplierId);line2=refLabel(options,'projectId',r.projectId)+' · '+refLabel(options,'materialId',r.materialId);
      line3=Number(r.receivedQty)+'/'+Number(r.quantity)+' · '+formatCad(Number(r.amountCents));
    }else if(resource==='safety'){
      title=longDate(String(r.workDate),locale)+' · '+String(r.activity);line2=refLabel(options,'projectId',r.projectId)+(r.locationId?' · '+refLabel(options,'locationId',r.locationId):'');
      line3=refLabel(options,'workerId',r.workerId)+(r.inspection?' · '+t('mobile.inspectionsOk'):'')+(r.acknowledged?' · '+t('mobile.signed'):'');
    }else if(resource==='daily-logs'){
      title=longDate(String(r.workDate),locale);line2=refLabel(options,'projectId',r.projectId)+(r.locationId?' · '+refLabel(options,'locationId',r.locationId):'');
      const author=r.authorName?String(r.authorName):(r.createdBy?String(r.createdBy):'');
      line3=(author?author+' · ':'')+(r.weatherSummary?String(r.weatherSummary):statusLabel(String(r.weatherSource||'WEATHER'),locale))+(Array.isArray(r.labourSnapshot)?' · '+t('mobile.labour',{n:r.labourSnapshot.length}):'');
    }else if(resource==='change-orders'){
      const num=typeof r.coNumber==='number'?'CO-'+String(r.coNumber).padStart(3,'0'):'CO';
      title=num+' · '+String(r.title||'');line2=refLabel(options,'projectId',r.projectId);
      const author=r.authorName?String(r.authorName):'';
      line3=(author?author+' · ':'')+formatCad(Number(r.priceTotalCents||0))+(r.scheduleImpactDays!=null?' · '+Number(r.scheduleImpactDays)+' d':'');
    }else if(resource==='projects'){
      title=String(r.name);line2=String(r.code)+' · '+String(r.city);line3=r.manager?String(r.manager):'';
    }else if(resource==='workers'){
      title=String(r.name);line2=String(r.trade)+' · '+statusLabel(String(r.payMode),locale);line3=r.email?String(r.email):'';
    }else{
      title=String(r.name??r.activity??r.code??r.id);line2=r.projectId?refLabel(options,'projectId',r.projectId):'';line3=r.workDate?longDate(String(r.workDate),locale):'';
    }
    return <li key={r.id}><Link href={href} className="mobile-card">
      <div className="mobile-card-row1"><strong>{title}</strong>{r.status!=null?<StatusBadge value={String(r.status)}/>:r.risk!=null&&resource==='safety'?<StatusBadge value={String(r.risk)}/>:null}</div>
      <div className="mobile-card-row2">{line2}</div>
      <div className="mobile-card-row3"><span>{line3}</span>{sync?<SyncBadge status={sync}/>:<ChevronRight size={18} className="card-chevron"/>}</div>
    </Link></li>;
  })}</ul>;
}

export function MobileBoard({rows,statuses,options}:{rows:Row[];statuses:string[];options:Options}){
  const {t,locale}=useI18n();
  return <div className="mobile-board">{statuses.map(status=>{
    const items=rows.filter(r=>r.status===status);
    return <details key={status} className="board-group" open={status!=='CANCELLED'}>
      <summary><StatusBadge value={status}/><b>{items.length}</b></summary>
      <ul className="mobile-card-list">{items.map(r=><li key={r.id}><Link href={'/tasks/'+r.id} className="mobile-card"><div className="mobile-card-row1"><strong>{r.name}</strong><StatusBadge value={String(r.priority)}/></div><div className="mobile-card-row2">{options.projectId?.find(x=>x.id===r.projectId)?.label}</div><div className="mobile-card-row3"><span>{r.dueDate?t('mobile.due',{date:longDate(String(r.dueDate),locale)}):'—'}</span></div></Link></li>)}</ul>
    </details>;
  })}</div>;
}

export function AgendaCalendar({days,tasks}:{days:string[];tasks:Row[]}){
  const {t,locale}=useI18n();
  const today=new Date().toISOString().slice(0,10);
  const ordered=[...days].sort((a,b)=>a===today?-1:b===today?1:a.localeCompare(b));
  return <div className="agenda-list">{ordered.map(day=>{
    const items=tasks.filter(task=>task.dueDate===day);
    return <section key={day} className={'agenda-day'+(day===today?' is-today':'')}>
      <header><b>{longDate(day,locale)}</b>{day===today&&<span className="today-pill">{t('mobile.today')}</span>}</header>
      {items.length===0?<p className="muted">{t('mobile.noTasks')}</p>:items.map(task=><Link key={task.id} href={'/tasks/'+task.id} className="mobile-card"><div className="mobile-card-row1"><strong>{task.name}</strong><StatusBadge value={String(task.status)}/></div></Link>)}
    </section>;
  })}</div>;
}
