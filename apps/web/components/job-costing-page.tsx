'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {AlertTriangle,ArrowUpRight,FileDown,RefreshCw} from 'lucide-react';
import {api,message,ApiError,type Actor,type Row} from './api';
import {Button,Card,Empty,ErrorBox,Kpi,Loading,PageHeader} from './ui';
import {useI18n,statusLabel} from './i18n';

type JobCostAlert='OK'|'WARN'|'OVER'|'NO_BUDGET';
type JobCostRow={
  costCodeId:string|null;code:string;description:string;category:string;
  budgetedCents:number;coImpactCents:number;revisedCents:number;committedCents:number;
  actualCents:number;remainingCents:number|null;consumedPct:number|null;alert:JobCostAlert;
  projectedFinalCents:number|null;
};
type Panel={
  projectId:string;projectName:string;projectCode:string;hasBudget:boolean;
  startDate:string;endDate:string;asOfDate:string;projectionMethod:string;roundingRule:string;
  totals:JobCostRow;rows:JobCostRow[];
};

function formatConsumed(pct:number|null){
  if(pct==null)return '—';
  return Number.isInteger(pct)?pct+'%':pct.toFixed(2).replace(/\.?0+$/,'')+'%';
}

function AlertPill({alert,t}:{alert:JobCostAlert;t:(k:string)=>string}){
  if(alert==='NO_BUDGET')return <span className="badge badge-rich">{t('jc.noBudgetShort')}</span>;
  if(alert==='OVER')return <span className="badge badge-rich red"><AlertTriangle size={12}/>{t('jc.over')}</span>;
  if(alert==='WARN')return <span className="badge badge-rich amber"><AlertTriangle size={12}/>{t('jc.warn')}</span>;
  return <span className="badge badge-rich green">{t('jc.ok')}</span>;
}

function codeLabel(code:string,locale:Parameters<typeof statusLabel>[1]){
  return statusLabel(code,locale)||code;
}

function rowDescription(r:Pick<JobCostRow,'code'|'description'>,t:(k:string)=>string){
  if(r.code==='TOTAL')return t('jc.projectTotal');
  if(r.code==='UNALLOCATED'||r.description==='Costs not linked to a cost code')return t('jc.unallocated');
  return r.description;
}

export function JobCostingPage({actor,projectId}:{actor:Actor;projectId?:string}){
  const {t,locale,formatCad,translateError}=useI18n();
  const [projects,setProjects]=useState<Row[]>([]);
  const [selected,setSelected]=useState(projectId||'');
  const [panel,setPanel]=useState<Panel|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);

  useEffect(()=>{
    if(actor.role==='WORKER'){setError(translateError('FORBIDDEN','Forbidden'));setLoading(false);return;}
    api<{items:Row[]}>('/records/projects?limit=200').then(r=>{
      setProjects(r.items);
      if(!selected&&r.items[0])setSelected(String(r.items[0].id));
    }).catch(e=>setError(e instanceof ApiError?translateError(e.code,e.message,e.vars):message(e))).finally(()=>setLoading(false));
  },[actor.role,translateError]);

  useEffect(()=>{
    if(!selected||actor.role==='WORKER')return;
    setLoading(true);setError('');
    api<Panel>('/records/projects/'+selected+'/job-costing')
      .then(setPanel)
      .catch(e=>{setPanel(null);setError(message(e));})
      .finally(()=>setLoading(false));
  },[selected,actor.role]);

  if(actor.role==='WORKER')return <Empty title={t('state.forbidden')} description={t('state.forbiddenHelp')}/>;

  const noBudget=!!panel&&(!panel.hasBudget||panel.totals.alert==='NO_BUDGET');

  return <><PageHeader title={t('jc.title')} description={t('jc.description')}
    action={<div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <Button variant="outline" asChild><Link href="/cost-codes">{t('jc.codes')}</Link></Button>
      {selected&&<Button variant="outline" asChild><a href={'/api/records/projects/'+selected+'/job-costing.csv?locale='+encodeURIComponent(locale)}><FileDown size={18}/>{t('jc.export')}</a></Button>}
      <Button variant="outline" onClick={()=>setSelected(s=>s)}><RefreshCw size={17}/>{t('refresh')}</Button>
    </div>}/>
  <div className="period-bar"><label>{t('nav.projects')}<select value={selected} onChange={e=>setSelected(e.target.value)} aria-label={t('nav.projects')}>
    {projects.map(p=><option key={p.id} value={String(p.id)}>{String(p.name)} ({String(p.code)})</option>)}
  </select></label>
  {selected&&<Link className="text-link" href={'/projects/'+selected}>{t('action.open')} <ArrowUpRight size={14}/></Link>}
  </div>
  <ErrorBox error={error}/>
  {loading&&!panel?<Loading/>:panel?<>
    {noBudget&&<div className="cache-banner" role="status">{t('jc.noBudget')}</div>}
    <div className="kpis">
      {!noBudget&&<>
        <Kpi label={t('jc.budgeted')} value={formatCad(panel.totals.budgetedCents)} detail={panel.projectCode}/>
        <Kpi label={t('jc.revised')} value={formatCad(panel.totals.revisedCents)} detail={t('jc.budgeted')+' + CO'}/>
      </>}
      <Kpi label={t('jc.committed')} value={formatCad(panel.totals.committedCents)} detail={t('jc.posAbbrev')}/>
      <Kpi label={t('jc.actual')} value={formatCad(panel.totals.actualCents)} detail={noBudget?panel.projectCode:(t('jc.remaining')+': '+(panel.totals.remainingCents==null?'—':formatCad(panel.totals.remainingCents)))}/>
      {!noBudget&&<>
        <Kpi label={t('jc.projected')} value={panel.totals.projectedFinalCents==null?'—':formatCad(panel.totals.projectedFinalCents)} detail={panel.asOfDate}/>
        <div className="kpi"><AlertPill alert={panel.totals.alert} t={t}/><strong>{formatConsumed(panel.totals.consumedPct)}</strong><span>{t('jc.consumed')}</span></div>
      </>}
      {noBudget&&<div className="kpi"><AlertPill alert="NO_BUDGET" t={t}/><strong>{t('jc.noBudgetShort')}</strong><span>{t('jc.alert')}</span></div>}
    </div>
    <Card title={t('jc.panel')} sub={t('jc.method')} className="table-panel">
      <div className="table-scroll desktop-only-table" role="region" aria-label={t('jc.panel')} tabIndex={0}>
        <table className="data-table"><thead><tr>
          <th>{t('nav.costCodes')}</th>
          {!noBudget&&<><th>{t('jc.budgeted')}</th><th>{t('jc.revised')}</th></>}
          <th>{t('jc.committed')}</th>
          <th>{t('jc.actual')}</th>
          {!noBudget&&<><th>{t('jc.remaining')}</th><th>{t('jc.consumed')}</th><th>{t('jc.projected')}</th></>}
          <th>{t('jc.alert')}</th>
        </tr></thead><tbody>
          <tr className="data-row"><td><strong>{codeLabel(panel.totals.code,locale)}</strong><small className="table-sub">{rowDescription(panel.totals,t)}</small></td>
            {!noBudget&&<><td className="num">{formatCad(panel.totals.budgetedCents)}</td><td className="num">{formatCad(panel.totals.revisedCents)}</td></>}
            <td className="num">{formatCad(panel.totals.committedCents)}</td><td className="num">{formatCad(panel.totals.actualCents)}</td>
            {!noBudget&&<>
              <td className="num">{panel.totals.remainingCents==null?'—':formatCad(panel.totals.remainingCents)}</td>
              <td className="num">{formatConsumed(panel.totals.consumedPct)}</td>
              <td className="num">{panel.totals.projectedFinalCents==null?'—':formatCad(panel.totals.projectedFinalCents)}</td>
            </>}
            <td><AlertPill alert={panel.totals.alert} t={t}/></td></tr>
          {panel.rows.map(r=>{
            const rowNoBudget=r.alert==='NO_BUDGET'||noBudget;
            return <tr key={r.costCodeId??'unalloc'} className="data-row">
            <td><Link className="record-link" href={r.costCodeId?'/cost-codes/'+r.costCodeId:'/cost-codes'}><strong>{codeLabel(r.code,locale)}</strong></Link><small className="table-sub">{rowDescription(r,t)} · {statusLabel(r.category,locale)}</small></td>
            {!noBudget&&<><td className="num">{formatCad(r.budgetedCents)}</td><td className="num">{formatCad(r.revisedCents)}</td></>}
            <td className="num">{formatCad(r.committedCents)}</td><td className="num">{formatCad(r.actualCents)}</td>
            {!noBudget&&<>
              <td className="num">{r.remainingCents==null?'—':formatCad(r.remainingCents)}</td>
              <td className="num">{formatConsumed(r.consumedPct)}</td>
              <td className="num">{r.projectedFinalCents==null?'—':formatCad(r.projectedFinalCents)}</td>
            </>}
            <td><AlertPill alert={rowNoBudget?'NO_BUDGET':r.alert} t={t}/></td>
          </tr>;})}
        </tbody></table>
        {!panel.rows.length&&<Empty title={t('empty.costCodes')} action={<Button asChild><Link href="/cost-codes/new">{t('action.new')}</Link></Button>}/>}
      </div>
      <ul className="mobile-card-list">{[panel.totals,...panel.rows].map(r=>{
        const rowNoBudget=r.alert==='NO_BUDGET'||noBudget;
        return <li key={r.costCodeId??r.code} className="mobile-card">
        <div className="mobile-card-row1"><strong>{codeLabel(r.code,locale)}</strong><AlertPill alert={rowNoBudget?'NO_BUDGET':r.alert} t={t}/></div>
        <div className="mobile-card-row2">{rowDescription(r,t)}</div>
        <div className="mobile-card-row3"><span>{t('jc.actual')} {formatCad(r.actualCents)} · {t('jc.committed')} {formatCad(r.committedCents)}{!rowNoBudget?` · ${t('jc.revised')} ${formatCad(r.revisedCents)}`:''}</span></div>
      </li>;})}</ul>
    </Card>
  </>:<Empty title={t('jc.title')} description={t('empty.costCodes')}/>}
  </>;
}

export function ProjectJobCostSection({projectId}:{projectId:string}){
  const {t,formatCad}=useI18n();
  const [panel,setPanel]=useState<Panel|null>(null);
  useEffect(()=>{api<Panel>('/records/projects/'+projectId+'/job-costing').then(setPanel).catch(()=>setPanel(null));},[projectId]);
  if(!panel)return null;
  const noBudget=!panel.hasBudget||panel.totals.alert==='NO_BUDGET';
  return <Card title={t('jc.title')} sub={noBudget?t('jc.noBudget'):undefined} action={<Link className="text-link" href={'/job-costing/'+projectId}>{t('jc.open')} <ArrowUpRight size={14}/></Link>}>
    <div className="kpis" style={{marginBottom:0}}>
      {!noBudget&&<>
        <Kpi label={t('jc.budgeted')} value={formatCad(panel.totals.budgetedCents)} detail="CAD"/>
        <Kpi label={t('jc.revised')} value={formatCad(panel.totals.revisedCents)} detail="CAD"/>
      </>}
      <Kpi label={t('jc.actual')} value={formatCad(panel.totals.actualCents)} detail="CAD"/>
      <Kpi label={t('jc.committed')} value={formatCad(panel.totals.committedCents)} detail="CAD"/>
    </div>
    {noBudget&&<p className="muted" style={{marginTop:12}}><AlertPill alert="NO_BUDGET" t={t}/> {t('jc.noBudget')}</p>}
    {!noBudget&&(panel.totals.alert==='OVER'||panel.totals.alert==='WARN')&&<p className="muted" style={{marginTop:12}}><AlertPill alert={panel.totals.alert} t={t}/> {formatConsumed(panel.totals.consumedPct)} {t('jc.consumed')}</p>}
  </Card>;
}
