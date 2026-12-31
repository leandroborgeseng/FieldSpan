'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {DEFAULT_LOCALE,intlTag,normalizeLocale,resolveAcceptLanguage,translate,type AppLocale} from '@fieldspan/i18n';

function detect():AppLocale{
  try{
    const stored=normalizeLocale(localStorage.getItem('fs-locale'));
    if(stored)return stored;
  }catch{/* ignore */}
  if(typeof navigator!=='undefined'){
    const header=(navigator.languages?.join(',')||navigator.language)||'';
    return resolveAcceptLanguage(header);
  }
  return DEFAULT_LOCALE;
}

export default function OfflinePage(){
  const [locale,setLocale]=useState<AppLocale>(DEFAULT_LOCALE);
  useEffect(()=>{
    const loc=detect();
    setLocale(loc);
    document.documentElement.lang=intlTag(loc);
    document.title=translate(loc,'app.title');
  },[]);
  const t=(k:string)=>translate(locale,k);
  return (
    <main className="offline-shell" lang={intlTag(locale)}>
      <header className="offline-top">
        <strong>FieldSpan</strong>
        <span className="conn-chip offline">{t('offline.chip')}</span>
      </header>
      <section className="offline-body">
        <h1>{t('offline.title')}</h1>
        <p>{t('offline.body')}</p>
        <nav className="offline-links" aria-label={t('offline.shortcuts')}>
          <Link href="/timesheets">{t('nav.timesheets')}</Link>
          <Link href="/timesheets/new">{t('offline.newTimesheet')}</Link>
          <Link href="/safety">{t('nav.safety')}</Link>
          <Link href="/safety/new">{t('offline.newJha')}</Link>
          <Link href="/tasks">{t('nav.tasks')}</Link>
          <Link href="/more">{t('offline.moreSync')}</Link>
        </nav>
      </section>
      <nav className="mobile-bottom offline-bottom" aria-label={t('aria.primaryNav')}>
        <Link href="/">{t('nav.today')}</Link>
        <Link href="/timesheets">{t('nav.time')}</Link>
        <Link href="/tasks">{t('nav.tasks')}</Link>
        <Link href="/safety">{t('nav.safety')}</Link>
        <Link href="/more">{t('nav.more')}</Link>
      </nav>
    </main>
  );
}
