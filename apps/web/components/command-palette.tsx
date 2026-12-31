'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Search,CornerDownLeft} from 'lucide-react';
import {defaultPaletteActions,filterPaletteActions,type PaletteAction} from './palette-actions';
import {useI18n} from './i18n';
import type {Actor} from './api';

export function CommandPalette({actor,open,onOpenChange,onShowShortcuts}:{actor:Actor;open:boolean;onOpenChange:(v:boolean)=>void;onShowShortcuts:()=>void}){
  const {t}=useI18n();
  const router=useRouter();
  const [query,setQuery]=useState('');
  const [active,setActive]=useState(0);
  const inputRef=useRef<HTMLInputElement>(null);
  const actions=useMemo(()=>defaultPaletteActions(actor.role),[actor.role]);
  const localize=(a:PaletteAction)=>({label:t(a.labelKey),group:t(a.groupKey)});
  const filtered=useMemo(()=>filterPaletteActions(actions,query,localize),[actions,query,t]);

  useEffect(()=>{
    if(!open){setQuery('');setActive(0);return;}
    const id=requestAnimationFrame(()=>inputRef.current?.focus());
    return ()=>cancelAnimationFrame(id);
  },[open]);

  useEffect(()=>{setActive(0);},[query]);

  function run(action:PaletteAction){
    onOpenChange(false);
    if(action.id==='help-shortcuts'||action.href==='#shortcuts'){onShowShortcuts();return;}
    if(action.run){action.run();return;}
    if(action.href)router.push(action.href);
  }

  if(!open)return null;
  return <div className="cmdk-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onOpenChange(false);}}>
    <div className="cmdk" role="dialog" aria-modal="true" aria-label={t('palette.title')}>
      <div className="cmdk-input"><Search size={18}/><label className="sr-only" htmlFor="cmdk-search">{t('palette.searchLabel')}</label><input id="cmdk-search" ref={inputRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('palette.placeholder')} aria-label={t('palette.searchLabel')} name="command-search"
        onKeyDown={e=>{
          if(e.key==='Escape'){e.preventDefault();onOpenChange(false);}
          if(e.key==='ArrowDown'){e.preventDefault();setActive(i=>Math.min(filtered.length-1,i+1));}
          if(e.key==='ArrowUp'){e.preventDefault();setActive(i=>Math.max(0,i-1));}
          if(e.key==='Enter'&&filtered[active]){e.preventDefault();run(filtered[active]);}
        }}/></div>
      <div className="cmdk-list" role="listbox" aria-label={t('palette.results')}>
        {filtered.length===0?<p className="muted cmdk-empty">{t('palette.empty')}</p>:filtered.map((a,i)=>{const loc=localize(a);return <button key={a.id} type="button" role="option" aria-selected={i===active} className={'cmdk-item'+(i===active?' active':'')} onMouseEnter={()=>setActive(i)} onClick={()=>run(a)}>
          <span><small>{loc.group}</small><strong>{loc.label}</strong></span><CornerDownLeft size={14}/>
        </button>;})}
      </div>
      <div className="cmdk-foot"><kbd>Esc</kbd> {t('palette.close')} · <kbd>⌘K</kbd> {t('palette.toggle')}</div>
    </div>
  </div>;
}

export function ShortcutsMap({open,onClose}:{open:boolean;onClose:()=>void}){
  const {t}=useI18n();
  if(!open)return null;
  const rows=[
    ['Ctrl / ⌘ K',t('shortcut.palette')],
    ['?',t('shortcut.map')],
    ['Esc',t('shortcut.esc')],
    ['g then o / t / p / a',t('shortcut.goto')],
  ];
  return <div className="cmdk-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="cmdk shortcuts-map" role="dialog" aria-modal="true" aria-label={t('shortcut.title')}>
      <h2>{t('shortcut.title')}</h2>
      <table><tbody>{rows.map(([k,v])=><tr key={k}><th scope="row"><kbd>{k}</kbd></th><td>{v}</td></tr>)}</tbody></table>
      <button type="button" className="button button-outline button-sm" onClick={onClose}>{t('palette.close')}</button>
    </div>
  </div>;
}
