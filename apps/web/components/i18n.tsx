'use client';
import {createContext,useCallback,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import {
  DEFAULT_LOCALE,
  ENABLED_LOCALES,
  SELECTABLE_LOCALES,
  catalogsByLocale,
  formatCad,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelative,
  intlTag,
  resolveAcceptLanguage,
  resolveActiveLocale,
  translate,
  errorMessageKey,
  type AppLocale,
} from '@fieldspan/i18n';

export type Locale=AppLocale;
type Vars=Record<string,string|number>;

const STORAGE_KEY='fs-locale';

type I18nValue={
  locale:Locale;
  intl:string;
  t:(k:string,vars?:Vars)=>string;
  setLocale:(l:Locale)=>void;
  selectable:readonly Locale[];
  formatCad:(cents:number)=>string;
  formatDate:(value:string|Date,options?:Intl.DateTimeFormatOptions)=>string;
  formatDateTime:(value:string|Date,options?:Intl.DateTimeFormatOptions)=>string;
  formatNumber:(value:number,options?:Intl.NumberFormatOptions)=>string;
  formatRelative:(from:Date|number,to?:Date|number)=>string;
  translateError:(code:string|undefined,fallback:string,vars?:Vars)=>string;
};

const Ctx=createContext<I18nValue>({
  locale:DEFAULT_LOCALE,
  intl:intlTag(DEFAULT_LOCALE),
  t:k=>k,
  setLocale:()=>{},
  selectable:SELECTABLE_LOCALES,
  formatCad:c=>formatCad(c,DEFAULT_LOCALE),
  formatDate:v=>formatDate(v,DEFAULT_LOCALE),
  formatDateTime:v=>formatDateTime(v,DEFAULT_LOCALE),
  formatNumber:v=>formatNumber(v,DEFAULT_LOCALE),
  formatRelative:f=>formatRelative(f,DEFAULT_LOCALE),
  translateError:(_c,f)=>f,
});

function readStoredLocale():Locale{
  if(typeof window==='undefined')return DEFAULT_LOCALE;
  try{return resolveActiveLocale(localStorage.getItem(STORAGE_KEY));}catch{return DEFAULT_LOCALE;}
}

function detectBrowserLocale():Locale{
  if(typeof navigator==='undefined')return DEFAULT_LOCALE;
  const header=(navigator.languages&&navigator.languages.length?navigator.languages.join(','):navigator.language)||'';
  return resolveAcceptLanguage(header,ENABLED_LOCALES);
}

export function I18nProvider({children,initial,accountLocale}:{children:ReactNode;initial?:Locale|null;accountLocale?:string|null}){
  const seed=resolveActiveLocale(accountLocale??initial);
  const [locale,setLocaleState]=useState<Locale>(seed);

  useEffect(()=>{
    const fromAccount=accountLocale!=null&&accountLocale!==''?resolveActiveLocale(accountLocale):null;
    if(accountLocale!=null&&accountLocale!==''){setLocaleState(fromAccount??DEFAULT_LOCALE);return;}
    const storedRaw=typeof window!=='undefined'?(()=>{try{return localStorage.getItem(STORAGE_KEY);}catch{return null;}})():null;
    if(storedRaw){setLocaleState(resolveActiveLocale(storedRaw));return;}
    setLocaleState(detectBrowserLocale());
  },[accountLocale]);

  useEffect(()=>{
    if(typeof document==='undefined')return;
    document.documentElement.lang=intlTag(locale);
    const title=translate(locale,'app.title');
    document.title=title;
    const node=document.querySelector('title');
    if(node)node.textContent=title;
    try{localStorage.setItem(STORAGE_KEY,locale);}catch{/* ignore */}
  },[locale]);

  const setLocale=useCallback((l:Locale)=>{
    setLocaleState(resolveActiveLocale(l));
  },[]);

  const value=useMemo<I18nValue>(()=>({
    locale,
    intl:intlTag(locale),
    selectable:SELECTABLE_LOCALES,
    setLocale,
    t:(k,vars)=>translate(locale,k,vars),
    formatCad:c=>formatCad(c,locale),
    formatDate:(v,o)=>formatDate(v,locale,o),
    formatDateTime:(v,o)=>formatDateTime(v,locale,o),
    formatNumber:(v,o)=>formatNumber(v,locale,o),
    formatRelative:(f,to)=>formatRelative(f,locale,to),
    translateError:(code,fallback,vars)=>{
      if(code){
        const key=errorMessageKey(code);
        const translated=translate(locale,key,vars);
        if(translated!==key)return translated;
      }
      // Unknown / missing code → generic translated fallback (never leave English API text as primary).
      const generic=translate(locale,'errors.GENERIC');
      return generic!=='errors.GENERIC'?generic:(fallback||translate(locale,'errors.UNKNOWN'));
    },
  }),[locale,setLocale]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n=()=>useContext(Ctx);

/** Display label for stored enums / units / audit actions / resource keys. DB values stay English. */
export function statusLabel(status:string,locale:Locale){
  const raw=String(status??'');
  if(!raw)return '';
  const candidates=[
    'status.'+raw,
    'unit.'+raw,
    'role.'+raw,
    'resource.'+raw+'.title',
    'resource.'+raw+'.singular',
  ];
  for(const key of candidates){
    const translated=translate(locale,key);
    if(translated!==key)return translated;
  }
  return raw.replaceAll('_',' ');
}

export function pluralLabel(locale:Locale,baseKey:string,n:number,vars?:Vars){
  const count=Number(n);
  const pick=(suffix:string)=>{
    const key=baseKey+'_'+suffix;
    const translated=translate(locale,key,{n:count,...vars});
    return translated!==key?translated:null;
  };
  // Match translatePlural: zero → _zero or _other (pt CLDR would pick "one" for 0).
  if(count===0){
    const zero=pick('zero')??pick('other');
    if(zero)return zero;
  }
  const tag=intlTag(locale);
  const cat=new Intl.PluralRules(tag).select(count);
  return pick(cat)??translate(locale,baseKey,{n:count,...vars});
}

export function resourceTitle(resource:string,locale:Locale,fallback:string){
  return translate(locale,'resource.'+resource+'.title')===('resource.'+resource+'.title')?fallback:translate(locale,'resource.'+resource+'.title');
}

export function fieldLabel(resource:string,fieldKey:string,fallback:string,locale:Locale){
  const key='field.'+resource+'.'+fieldKey;
  const translated=translate(locale,key);
  return translated===key?fallback:translated;
}

/** Expose catalogs for offline / SW consumers that cannot use the React hook. */
export function offlineMessages(locale:Locale){
  return catalogsByLocale[locale]??catalogsByLocale.en;
}
