'use client';
import {useEffect,useState} from 'react';
import {Download,Share,X} from 'lucide-react';
import {useI18n} from './i18n';
import {Button} from './ui';

type BIPEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>};

function isIos(){
  if(typeof navigator==='undefined')return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
}
function isStandalone(){
  if(typeof window==='undefined')return false;
  return window.matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;
}

export function InstallPrompt(){
  const {t}=useI18n();
  const [deferred,setDeferred]=useState<BIPEvent|null>(null);
  const [showIos,setShowIos]=useState(false);
  const [dismissed,setDismissed]=useState(true);

  useEffect(()=>{
    if(isStandalone())return;
    const visits=Number(localStorage.getItem('fs-visits')||'0')+1;
    localStorage.setItem('fs-visits',String(visits));
    const hide=localStorage.getItem('fs-install-dismissed')==='1';
    if(hide||visits<2){setDismissed(true);return;}
    setDismissed(false);
    const onBip=(e:Event)=>{e.preventDefault();setDeferred(e as BIPEvent);};
    window.addEventListener('beforeinstallprompt',onBip);
    if(isIos())setShowIos(true);
    return ()=>window.removeEventListener('beforeinstallprompt',onBip);
  },[]);

  if(dismissed||isStandalone())return null;
  if(!deferred&&!showIos)return null;

  async function install(){
    if(!deferred)return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    localStorage.setItem('fs-install-dismissed','1');
    setDismissed(true);
  }
  function later(){
    localStorage.setItem('fs-install-dismissed','1');
    setDismissed(true);
  }

  return <aside className="install-prompt" role="dialog" aria-label={t('install.title')}>
    <button className="install-close" aria-label={t('install.dismiss')} onClick={later}><X size={18}/></button>
    <strong>{t('install.title')}</strong>
    <p>{showIos&&!deferred?t('install.ios'):t('install.body')}</p>
    <div className="install-actions">
      {deferred?<Button onClick={install}><Download size={16}/>{t('install.action')}</Button>:showIos?<span className="ios-hint"><Share size={16}/> {t('install.shareAdd')}</span>:null}
      <Button variant="ghost" onClick={later}>{t('install.later')}</Button>
    </div>
  </aside>;
}
