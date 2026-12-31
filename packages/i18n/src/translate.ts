import type {AppLocale} from './locales';
import {DEFAULT_LOCALE,isAppLocale,normalizeLocale} from './locales';
import en from './messages/en.json';
import ptBR from './messages/pt-BR.json';
import es from './messages/es.json';
import frCA from './messages/fr-CA.json';

export type MessageKey=keyof typeof en;
export type MessageDict=Record<string,string>;
export type Vars=Record<string,string|number>;

const catalogs:Record<AppLocale,MessageDict>={
  en:en as MessageDict,
  'pt-BR':ptBR as MessageDict,
  es:es as MessageDict,
  'fr-CA':frCA as MessageDict,
};

export function catalog(locale:AppLocale):MessageDict{
  return catalogs[locale]??catalogs.en;
}

export function translate(locale:AppLocale|string|null|undefined,key:string,vars?:Vars):string{
  const loc=normalizeLocale(locale)??(isAppLocale(locale)?locale:DEFAULT_LOCALE);
  let s=catalogs[loc]?.[key]??catalogs[DEFAULT_LOCALE][key]??key;
  if(vars)for(const [a,b] of Object.entries(vars))s=s.replaceAll('{'+a+'}',String(b));
  return s;
}

/** Prefer `{base}_{one|other}` via Intl.PluralRules; fall back to `{base}`. */
export function translatePlural(locale:AppLocale|string|null|undefined,baseKey:string,n:number,vars?:Vars):string{
  const loc=normalizeLocale(locale)??(isAppLocale(locale)?locale:DEFAULT_LOCALE);
  const tag=loc==='en'?'en-CA':loc;
  const cat=new Intl.PluralRules(tag).select(Number(n));
  const specific=baseKey+'_'+cat;
  if((catalogs[loc]?.[specific]??catalogs[DEFAULT_LOCALE][specific])){
    return translate(loc,specific,{n,...vars});
  }
  return translate(loc,baseKey,{n,...vars});
}

export function tFactory(locale:AppLocale){
  return (key:string,vars?:Vars)=>translate(locale,key,vars);
}

export const messageKeys=Object.keys(en) as MessageKey[];
export const catalogsByLocale=catalogs;
