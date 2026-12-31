import type {AppLocale} from './locales';
import {intlTag} from './locales';

/** CAD money from integer cents — always currency:'CAD', never hand-formatted. */
export function formatCad(cents:number,locale:AppLocale='en'):string{
  return new Intl.NumberFormat(intlTag(locale),{
    style:'currency',
    currency:'CAD',
    currencyDisplay:'narrowSymbol',
  }).format(cents/100);
}

export function formatNumber(value:number,locale:AppLocale='en',options?:Intl.NumberFormatOptions):string{
  return new Intl.NumberFormat(intlTag(locale),options).format(value);
}

/**
 * Parse a user-entered decimal using the active locale's separators.
 * pt-BR/es: "7,5" → 7.5; en: "7.5" → 7.5. Never returns NaN (null on failure).
 */
export function parseLocaleNumber(raw:unknown,locale:AppLocale='en'):number|null{
  if(raw===null||raw===undefined)return null;
  if(typeof raw==='number')return Number.isFinite(raw)?raw:null;
  let s=String(raw).trim();
  if(!s)return null;
  s=s.replace(/\s/g,'');
  const tag=intlTag(locale);
  const parts=new Intl.NumberFormat(tag).formatToParts(12345.6);
  const group=parts.find(p=>p.type==='group')?.value??',';
  const decimal=parts.find(p=>p.type==='decimal')?.value??'.';
  if(group)s=s.split(group).join('');
  if(decimal&&decimal!=='.')s=s.replace(decimal,'.');
  // Tolerate the "other" separator when unambiguous (e.g. "7.5" while typing in pt-BR).
  if(!decimal||decimal==='.'){
    // en: already normalized
  }else if(s.includes(',')&&!s.includes('.')){
    s=s.replace(',','.');
  }
  const n=Number(s);
  return Number.isFinite(n)?n:null;
}

export function formatDate(value:string|Date,locale:AppLocale='en',options?:Intl.DateTimeFormatOptions):string{
  const d=value instanceof Date?value:new Date(value.length===10?value+'T12:00:00Z':value);
  return new Intl.DateTimeFormat(intlTag(locale),{
    month:'short',day:'numeric',year:'numeric',timeZone:'UTC',
    ...options,
  }).format(d);
}

export function formatDateTime(value:string|Date,locale:AppLocale='en',options?:Intl.DateTimeFormatOptions):string{
  const d=value instanceof Date?value:new Date(value);
  return new Intl.DateTimeFormat(intlTag(locale),{
    dateStyle:'short',timeStyle:'short',...options,
  }).format(d);
}

export function formatRelative(from:Date|number,locale:AppLocale='en',to:Date|number=Date.now()):string{
  const start=typeof from==='number'?from:from.getTime();
  const end=typeof to==='number'?to:to.getTime();
  const deltaSec=Math.round((start-end)/1000);
  const abs=Math.abs(deltaSec);
  const rtf=new Intl.RelativeTimeFormat(intlTag(locale),{numeric:'auto'});
  if(abs<60)return rtf.format(deltaSec,'second');
  if(abs<3600)return rtf.format(Math.round(deltaSec/60),'minute');
  if(abs<86400)return rtf.format(Math.round(deltaSec/3600),'hour');
  if(abs<604800)return rtf.format(Math.round(deltaSec/86400),'day');
  if(abs<2592000)return rtf.format(Math.round(deltaSec/604800),'week');
  if(abs<31536000)return rtf.format(Math.round(deltaSec/2592000),'month');
  return rtf.format(Math.round(deltaSec/31536000),'year');
}
