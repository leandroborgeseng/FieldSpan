import React from 'react';
import {Slot} from '@radix-ui/react-slot';
import {cva,type VariantProps} from 'class-variance-authority';
import {clsx} from 'clsx';
import {AlertCircle,Loader2,BarChart3,Inbox} from 'lucide-react';
import {useI18n,statusLabel} from './i18n';
const buttonVariants=cva('button',{variants:{variant:{default:'button-primary',outline:'button-outline',ghost:'button-ghost',danger:'button-danger'},size:{default:'button-md',sm:'button-sm'}},defaultVariants:{variant:'default',size:'default'}});
export function Button({asChild,variant,size,className,...p}:React.ButtonHTMLAttributes<HTMLButtonElement>&VariantProps<typeof buttonVariants>&{asChild?:boolean}){const C=asChild?Slot:'button';return <C className={clsx(buttonVariants({variant,size}),className)} {...p}/>}
export const Logo=({light=false}:{light?:boolean})=><div className={'brand '+(light?'brand-light':'')}><div className="brand-mark"><i/><i/><i/></div><span>FieldSpan</span></div>;
export function Badge({value}:{value:any}){const {locale}=useI18n();const raw=String(value??'');const color=['ACTIVE','APPROVED','COMPLETE','RECEIVED','VALID','LOW','ORDERED'].includes(raw)?'green':['SUBMITTED','IN_PROGRESS','PART_RECEIVED','HIGH','REVIEW','MEDIUM','ON_HOLD'].includes(raw)?'amber':['RETURNED','CANCELLED','EXPIRED','MISSING','INACTIVE'].includes(raw)?'red':'blue';return <span className={'badge '+color}>{statusLabel(raw,locale)||'—'}</span>}
export function ErrorBox({error}:{error:string}){return error?<div role="alert" className="error"><AlertCircle size={18}/><span>{error}</span></div>:null}
export function Loading(){
 const {t}=useI18n();
 const label=t('state.loadingWorkspace');
 return <div className="empty" aria-busy="true"><Loader2 className="spinner" size={27}/><span>{label==='state.loadingWorkspace'?'Loading workspace…':label}</span></div>;
}
export function SkeletonTable({ariaBusy=true}:{ariaBusy?:boolean}){
 const {t}=useI18n();
 const label=t('editor.loading');
 return <div className="skeleton-table" aria-busy={ariaBusy} aria-label={label==='editor.loading'?'Loading':label}><div className="skeleton-row"/><div className="skeleton-row"/><div className="skeleton-row"/><div className="skeleton-row"/><div className="skeleton-row"/></div>;
}
export function Empty({title,description,action}:{title?:string;description?:string;action?:React.ReactNode}){
 const {t}=useI18n();
 const resolvedTitle=title??t('empty.defaultTitle');
 const resolvedDescription=description??t('empty.defaultDescription');
 return <div className="empty"><span className="empty-icon"><Inbox size={26}/></span><strong>{resolvedTitle==='empty.defaultTitle'?'No records yet':resolvedTitle}</strong><span>{resolvedDescription==='empty.defaultDescription'?'New records will appear here.':resolvedDescription}</span>{action}</div>;
}
export function PageHeader({title,description,action}:{title:string;description:string;action?:React.ReactNode}){return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>}
export function Card({title,sub,action,children,className=''}:{title?:string;sub?:string;action?:React.ReactNode;children:React.ReactNode;className?:string}){return <section className={'panel '+className}>{title&&<div className="panel-heading"><div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{action}</div>}{children}</section>}
export function Kpi({label,value,detail,icon}:{label:string;value:string|number;detail:string;icon?:React.ReactNode}){return <div className="kpi"><div className="kpi-head"><span>{label}</span>{icon??<BarChart3 size={18}/>}</div><strong>{value}</strong><small>{detail}</small></div>}
export function Meter({value}:{value:number}){return <div className="meter-line"><div className="meter"><div style={{width:Math.min(100,Math.max(0,value))+'%'}}/></div><span>{Math.round(value)}%</span></div>}
