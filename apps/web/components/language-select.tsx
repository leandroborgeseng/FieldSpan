'use client';
import {useI18n,type Locale} from './i18n';
import {patch} from './api';

const ACTOR_CACHE_KEY='fs-actor-cache';
function bumpCachedActorLocale(locale:Locale){
  try{
    const raw=localStorage.getItem(ACTOR_CACHE_KEY);
    if(!raw)return;
    const actor=JSON.parse(raw);
    localStorage.setItem(ACTOR_CACHE_KEY,JSON.stringify({...actor,locale}));
  }catch{/* ignore */}
}

export function LanguageSelect({persist=true,id,className}:{persist?:boolean;id?:string;className?:string}){
  const {locale,setLocale,selectable,t}=useI18n();
  async function onChange(next:Locale){
    setLocale(next);
    bumpCachedActorLocale(next);
    if(!persist)return;
    try{await patch('/auth/locale',{locale:next});}catch{/* offline — localStorage already updated */}
  }
  return <select id={id} className={className} aria-label={t('locale.label')} value={locale} onChange={e=>onChange(e.target.value as Locale)}>
    {selectable.map(l=><option key={l} value={l}>{t('locale.'+l)}</option>)}
  </select>;
}

export function LanguageSegmented({persist=true}:{persist?:boolean}){
  const {locale,setLocale,selectable,t}=useI18n();
  async function pick(next:Locale){
    setLocale(next);
    bumpCachedActorLocale(next);
    if(!persist)return;
    try{await patch('/auth/locale',{locale:next});}catch{/* ignore */}
  }
  return <div className="segmented" role="group" aria-label={t('locale.label')}>
    {selectable.map(l=><button key={l} type="button" className={locale===l?'active':''} onClick={()=>void pick(l)} aria-pressed={locale===l}>{l==='pt-BR'?'PT':l.toUpperCase()}</button>)}
  </div>;
}
