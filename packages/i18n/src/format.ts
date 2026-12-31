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
 * Parse a user-entered decimal for the active locale.
 *
 * pt-BR / es:
 * - With comma → comma is decimal, dots are thousands (`1.234,56` → 1234.56).
 * - No comma, single `.` + 1–2 fractional digits (`7.5`, `1234.56`) → `.` is decimal.
 * - Ambiguous (`1.234` with no comma, multiple dots, multiple commas) → null (reject).
 *
 * en:
 * - Dot is decimal; commas are thousands (`1,234.56` → 1234.56).
 *
 * Never returns NaN. Empty → null. Invalid / ambiguous → null (caller shows validation).
 */
export function parseLocaleNumber(raw:unknown,locale:AppLocale='en'):number|null{
  if(raw===null||raw===undefined)return null;
  if(typeof raw==='number')return Number.isFinite(raw)?raw:null;
  let s=String(raw).trim().replace(/\s/g,'');
  if(!s)return null;
  const neg=s.startsWith('-');
  if(neg)s=s.slice(1);
  if(!s||s==='.'||s===',')return null;
  if(!/^[\d.,]+$/.test(s))return null;

  const commaCount=(s.match(/,/g)||[]).length;
  const dotCount=(s.match(/\./g)||[]).length;
  const isLatam=locale==='pt-BR'||locale==='es';

  let normalized:string;
  if(isLatam){
    if(commaCount>1)return null;
    if(commaCount===1){
      // 1.234,56 or 7,5 — dots are thousands
      const [intPart,frac]=s.split(',');
      if((frac??'').includes('.'))return null;
      normalized=intPart.replace(/\./g,'')+'.'+(frac??'');
    }else{
      // no comma
      if(dotCount===0){
        normalized=s;
      }else if(dotCount===1){
        const frac=s.split('.')[1]??'';
        if(frac.length===1||frac.length===2){
          // unambiguous decimal typed with ASCII dot
          normalized=s;
        }else{
          // 1.234 / 1.2345 — ambiguous thousands vs decimal → reject
          return null;
        }
      }else{
        // multiple dots without comma — ambiguous
        return null;
      }
    }
  }else{
    // en: comma = thousands, dot = decimal
    if(dotCount>1)return null;
    if(commaCount>0&&dotCount===0){
      // 1,234 → thousands only, or 1,5 ambiguous for en → reject bare comma decimals
      const parts=s.split(',');
      if(parts.length===2&&parts[1].length>0&&parts[1].length<=2&&parts[0].length<=3){
        // treat as invalid for en (comma is not decimal)
        return null;
      }
      normalized=s.replace(/,/g,'');
    }else{
      normalized=s.replace(/,/g,'');
    }
  }

  if(!/^\d+(\.\d+)?$/.test(normalized))return null;
  const n=Number((neg?'-':'')+normalized);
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
