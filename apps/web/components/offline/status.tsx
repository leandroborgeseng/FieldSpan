'use client';
import {useEffect,useState} from 'react';
import {CloudOff,Cloud,RefreshCw,AlertTriangle,Clock3,Check} from 'lucide-react';
import {subscribeSync,startSyncWatchers} from './sync';
import {useI18n,pluralLabel} from '../i18n';

export function ConnectionChip({hideWhenOnline=false}:{hideWhenOnline?:boolean}){
  const {t,locale}=useI18n();
  const [state,setState]=useState({online:true,pending:0,attention:0,syncing:false});
  useEffect(()=>{
    const stop=startSyncWatchers();
    const unsub=subscribeSync(setState);
    return ()=>{stop();unsub();}; // unsub returns boolean from Set.delete — ignore
  },[]);
  const quiet=state.online&&!state.pending&&!state.attention&&!state.syncing;
  if(hideWhenOnline&&quiet)return null;
  let label=t('status.online');
  let Icon=Cloud;
  let cls='conn-chip online';
  if(!state.online){label=t('status.offline');Icon=CloudOff;cls='conn-chip offline';}
  else if(state.attention){label=pluralLabel(locale,'status.attention',state.attention);Icon=AlertTriangle;cls='conn-chip attention';}
  else if(state.syncing){label=t('status.syncing');Icon=RefreshCw;cls='conn-chip syncing';}
  else if(state.pending){label=pluralLabel(locale,'status.pending',state.pending);Icon=Clock3;cls='conn-chip pending';}
  else {Icon=Check;}
  return <span className={cls} role="status" aria-live="polite"><Icon size={14} className={state.syncing?'spin':''}/><span>{label}</span></span>;
}

export function SyncBadge({status}:{status?:string}){
  const {t}=useI18n();
  if(!status||status==='synced')return <span className="sync-badge synced" title={t('sync.badge.synced')}><Check size={12}/> {t('sync.badge.synced')}</span>;
  if(status==='conflict')return <span className="sync-badge attention"><AlertTriangle size={12}/> {t('sync.badge.attention')}</span>;
  return <span className="sync-badge pending"><Clock3 size={12}/> {t('sync.badge.pending')}</span>;
}
