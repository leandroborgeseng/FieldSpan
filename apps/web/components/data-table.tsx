'use client';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {Columns3,Check,MoreHorizontal} from 'lucide-react';
import {Badge,Button} from './ui';
import {DENSITY_ROW_PX,NUMERIC_COLUMNS,readDensity,readVisibleColumns,sortRows,toggleSort,writeDensity,writeVisibleColumns,type SortState,type TableDensity} from './table-prefs';
import {useI18n,pluralLabel} from './i18n';

export type DataColumn={key:string;label:string;numeric?:boolean};
export type RowAction={id:string;label:string;onClick:()=>void;tone?:'primary'|'danger'|'default'};
export type DataRow=Record<string,any>&{id:string;version?:number};

type Props={
  listKey:string;
  columns:DataColumn[];
  rows:DataRow[];
  renderCell:(row:DataRow,key:string)=>ReactNode;
  hrefFor:(row:DataRow)=>string;
  selectable?:boolean;
  selectedIds?:Set<string>;
  onToggle?:(id:string)=>void;
  onToggleAll?:(ids:string[],checked:boolean)=>void;
  rowActions?:(row:DataRow)=>RowAction[];
  ariaLabel:string;
};

export function TableViewControls({listKey,allColumns,visible,onVisible}:{listKey:string;allColumns:DataColumn[];visible:string[];onVisible:(cols:string[])=>void}){
  const {t}=useI18n();
  const [density,setDensity]=useState<TableDensity>('default');
  const [open,setOpen]=useState(false);
  useEffect(()=>{setDensity(readDensity());},[]);
  function setD(d:TableDensity){setDensity(d);writeDensity(d);document.documentElement.dataset.tableDensity=d;}
  useEffect(()=>{document.documentElement.dataset.tableDensity=density;},[density]);
  return <div className="table-view-controls">
    <label className="density-select">{t('table.density')}
      <select aria-label={t('table.density')} value={density} onChange={e=>setD(e.target.value as TableDensity)}>
        <option value="compact">{t('table.compact')}</option>
        <option value="default">{t('table.default')}</option>
        <option value="comfortable">{t('table.comfortable')}</option>
      </select>
    </label>
    <div className="columns-menu">
      <Button type="button" variant="outline" size="sm" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Columns3 size={16}/> {t('table.columns')}</Button>
      {open&&<div className="columns-panel" role="menu">
        {allColumns.map(c=>{
          const on=visible.includes(c.key);
          return <label key={c.key} className="columns-item"><input type="checkbox" checked={on} onChange={()=>{
            const next=on?visible.filter(x=>x!==c.key):[...visible,c.key];
            const safe=next.length?next:[c.key];
            writeVisibleColumns(listKey,safe,allColumns.map(x=>x.key));onVisible(safe);
          }}/><span>{c.label}</span>{on&&<Check size={14}/>}</label>;
        })}
      </div>}
    </div>
    <span className="muted density-hint">{DENSITY_ROW_PX[density]} px</span>
  </div>;
}

export function DataTable({listKey,columns,rows,renderCell,hrefFor,selectable,selectedIds,onToggle,onToggleAll,rowActions,ariaLabel}:Props){
  const {t}=useI18n();
  const [sort,setSort]=useState<SortState>(null);
  const [menuFor,setMenuFor]=useState<string|null>(null);
  const allKeys=columns.map(c=>c.key);
  const [visible,setVisible]=useState(()=>readVisibleColumns(listKey,allKeys));
  useEffect(()=>{setVisible(readVisibleColumns(listKey,allKeys));},[listKey,allKeys.join('|')]);
  const shown=columns.filter(c=>visible.includes(c.key));
  const sorted=useMemo(()=>sortRows(rows,sort,(row,key)=>{
    const v=row[key];
    if(v===null||v===undefined||v==='')return '';
    if(typeof v==='number')return v;
    const n=Number(v);return Number.isFinite(n)&&String(v).trim()!==''&&/^-?\d+(\.\d+)?$/.test(String(v))?n:String(v);
  }),[rows,sort]);
  const allSelected=selectable&&sorted.length>0&&sorted.every(r=>selectedIds?.has(r.id));
  return <><TableViewControls listKey={listKey} allColumns={columns} visible={visible} onVisible={setVisible}/>
  <div className="desktop-only-table table-scroll" role="region" aria-label={ariaLabel} tabIndex={0}>
    <table className="data-table">
      <thead><tr>
        {selectable&&<th className="col-check"><input type="checkbox" aria-label={t('table.selectAll')} checked={!!allSelected} onChange={e=>onToggleAll?.(sorted.map(r=>r.id),e.target.checked)}/></th>}
        {shown.map((c,i)=>{
          const ariaSort=sort?.key===c.key?(sort.dir==='asc'?'ascending':'descending'):'none';
          const numeric=c.numeric??NUMERIC_COLUMNS.has(c.key);
          const sticky=i===0?'sticky-col'+(selectable?' with-check':''):'';
          return <th key={c.key} aria-sort={ariaSort as any} className={[numeric?'num':'',sticky].filter(Boolean).join(' ')||undefined}>
            <button type="button" className="th-sort" onClick={()=>setSort(s=>toggleSort(s,c.key))}>
              {c.label}{sort?.key===c.key?<span aria-hidden>{sort.dir==='asc'?' ↑':' ↓'}</span>:null}
            </button>
          </th>;
        })}
        {rowActions&&<th className="col-actions" aria-label={t('table.actions')}><span className="sr-only">{t('table.actions')}</span></th>}
      </tr></thead>
      <tbody>
        {sorted.map(row=>{
          const href=hrefFor(row);
          const actions=rowActions?.(row)??[];
          return <tr key={row.id} className={'data-row'+(selectedIds?.has(row.id)?' selected':'')} onClick={e=>{
            const target=e.target as HTMLElement;
            if(target.closest('a,button,input,label,.row-menu'))return;
            window.location.href=href;
          }}>
            {selectable&&<td className="col-check" onClick={e=>e.stopPropagation()}><input type="checkbox" aria-label={t('table.selectRow')} checked={!!selectedIds?.has(row.id)} onChange={()=>onToggle?.(row.id)}/></td>}
            {shown.map((c,i)=>{
              const numeric=c.numeric??NUMERIC_COLUMNS.has(c.key);
              const sticky=i===0?'sticky-col'+(selectable?' with-check':''):'';
              const content=c.key==='status'?<Badge value={row.status}/>:renderCell(row,c.key);
              return <td key={c.key} className={[numeric?'num':'',sticky].filter(Boolean).join(' ')||undefined}>{i===0?<Link className="record-link" href={href}>{content}</Link>:content}</td>;
            })}
            {rowActions&&<td className="col-actions" onClick={e=>e.stopPropagation()}>
              <div className="row-actions">
                {actions.filter(a=>a.tone==='primary'||a.id==='approve').slice(0,1).map(a=><Button key={a.id} size="sm" variant={a.tone==='danger'?'danger':'default'} onClick={a.onClick}>{a.label}</Button>)}
                {actions.filter(a=>a.id==='return').slice(0,1).map(a=><Button key={a.id} size="sm" variant="outline" onClick={a.onClick}>{a.label}</Button>)}
                {actions.length>2&&<div className="row-menu">
                  <button type="button" className="row-more" aria-label={t('table.more')} aria-expanded={menuFor===row.id} onClick={()=>setMenuFor(m=>m===row.id?null:row.id)}><MoreHorizontal size={16}/></button>
                  {menuFor===row.id&&<div className="row-menu-panel" role="menu">{actions.map(a=><button key={a.id} type="button" role="menuitem" onClick={()=>{setMenuFor(null);a.onClick();}}>{a.label}</button>)}</div>}
                </div>}
              </div>
            </td>}
          </tr>;
        })}
      </tbody>
    </table>
  </div></>;
}

export function BatchActionBar({count,onApprove,onReturn,onClear,busy,returnLabel}:{count:number;onApprove:()=>void;onReturn:()=>void;onClear:()=>void;busy?:boolean;returnLabel?:string}){
  const {t,locale}=useI18n();
  if(count<=0)return null;
  return <div className="batch-bar" role="region" aria-label={t('batch.bar')}>
    <strong>{pluralLabel(locale,'batch.selected',count)}</strong>
    <Button size="sm" disabled={busy} onClick={onApprove}>{t('action.approve')}</Button>
    <Button size="sm" variant="outline" disabled={busy} onClick={onReturn}>{returnLabel??t('action.return')}</Button>
    <Button size="sm" variant="ghost" disabled={busy} onClick={onClear}>{t('batch.clear')}</Button>
  </div>;
}
