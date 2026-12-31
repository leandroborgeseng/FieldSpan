/** App locales. Add a new language with a messages file + one registry line. */
export type AppLocale='en'|'pt-BR'|'es'|'fr-CA';

export type LocaleDefinition={
  /** Stable app locale id stored on User.locale / localStorage. */
  id:AppLocale;
  /** BCP 47 tag for Intl and <html lang>. */
  intl:string;
  /** Shown in the language selector when enabled. */
  labelKey:string;
  /** Partial catalogs fall back to en for missing keys. */
  partial?:boolean;
};

/**
 * Full locale registry (including catalogs that are not yet enabled in the UI).
 * Keep every messages file listed here so Accept-Language / storage can recognise them.
 */
export const LOCALES:readonly LocaleDefinition[]=[
  {id:'en',intl:'en-CA',labelKey:'locale.en'},
  {id:'pt-BR',intl:'pt-BR',labelKey:'locale.pt-BR'},
  {id:'es',intl:'es',labelKey:'locale.es'},
  // Migrated from the legacy in-file `fr` dictionary. Partial catalog with
  // English fallback for missing keys. Kept in the registry (and on disk) but
  // omitted from ENABLED_LOCALES until the catalog is complete.
  {id:'fr-CA',intl:'fr-CA',labelKey:'locale.fr-CA',partial:true},
];

/**
 * Locales shown in the language selector and accepted by preference APIs.
 * To enable a registered locale (e.g. fr-CA once complete): add its id here.
 */
export const ENABLED_LOCALES:readonly AppLocale[]=['en','pt-BR','es'];

export const DEFAULT_LOCALE:AppLocale='en';
/** Alias used by the UI seletor — always the enabled set. */
export const SELECTABLE_LOCALES=ENABLED_LOCALES;
export const ALL_LOCALE_IDS=LOCALES.map(l=>l.id) as AppLocale[];

const byId=Object.fromEntries(LOCALES.map(l=>[l.id,l])) as Record<AppLocale,LocaleDefinition>;
const enabled=new Set<AppLocale>(ENABLED_LOCALES);

export function isAppLocale(value:unknown):value is AppLocale{
  return typeof value==='string'&&Object.prototype.hasOwnProperty.call(byId,value);
}

export function isEnabledLocale(value:unknown):value is AppLocale{
  return isAppLocale(value)&&enabled.has(value);
}

/** Map legacy storage values (`fr`) and aliases onto registry ids (may be disabled). */
export function normalizeLocale(value:unknown):AppLocale|null{
  if(value==='fr'||value==='fr-ca'||value==='fr_CA')return 'fr-CA';
  if(value==='pt'||value==='pt-br'||value==='pt_BR')return 'pt-BR';
  if(value==='en-CA'||value==='en-ca'||value==='en_CA')return 'en';
  if(isAppLocale(value))return value;
  return null;
}

/**
 * Resolve a stored / requested locale for UI and API output.
 * Registered but disabled locales (e.g. fr-CA) fall back to `en` without
 * mutating persisted User.locale.
 */
export function resolveActiveLocale(value:unknown):AppLocale{
  const normalized=normalizeLocale(value);
  if(!normalized||!enabled.has(normalized))return DEFAULT_LOCALE;
  return normalized;
}

export function localeDef(locale:AppLocale):LocaleDefinition{
  return byId[locale]??byId.en;
}

export function intlTag(locale:AppLocale):string{
  return localeDef(locale).intl;
}

/**
 * Resolve Accept-Language / navigator.languages into an *enabled* app locale.
 * Unavailable / disabled matches (e.g. fr, fr-CA) fall back to `en`.
 */
export function resolveAcceptLanguage(header:string|null|undefined,available:readonly AppLocale[]=ENABLED_LOCALES):AppLocale{
  if(!header)return DEFAULT_LOCALE;
  const wanted=available.length?available:ENABLED_LOCALES;
  const parts=header.split(',').map(p=>{
    const [tag,qPart]=p.trim().split(';');
    const q=qPart?.startsWith('q=')?Number(qPart.slice(2)):1;
    return {tag:tag.toLowerCase(),q:Number.isFinite(q)?q:1};
  }).sort((a,b)=>b.q-a.q);
  for(const {tag} of parts){
    if(tag.startsWith('pt')){if(wanted.includes('pt-BR'))return 'pt-BR';}
    if(tag.startsWith('es')){if(wanted.includes('es'))return 'es';}
    if(tag.startsWith('fr')){if(wanted.includes('fr-CA'))return 'fr-CA';}
    if(tag.startsWith('en')){if(wanted.includes('en'))return 'en';}
  }
  return DEFAULT_LOCALE;
}
