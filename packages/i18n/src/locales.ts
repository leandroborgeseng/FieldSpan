/** App locales. Add a new language with a messages file + one registry line. */
export type AppLocale='en'|'pt-BR'|'es'|'fr-CA';

export type LocaleDefinition={
  /** Stable app locale id stored on User.locale / localStorage. */
  id:AppLocale;
  /** BCP 47 tag for Intl and <html lang>. */
  intl:string;
  /** Shown in the language selector. */
  labelKey:string;
  /** When false, locale is registered (e.g. fr-CA partial) but hidden from the selector. */
  selectable:boolean;
  /** Partial catalogs fall back to en for missing keys. */
  partial?:boolean;
};

/**
 * Locale registry — the only place to add a locale for selector + Accept-Language.
 * Example to enable French in the selector once complete:
 *   {id:'fr-CA', intl:'fr-CA', labelKey:'locale.fr-CA', selectable:true}
 */
export const LOCALES:readonly LocaleDefinition[]=[
  {id:'en',intl:'en-CA',labelKey:'locale.en',selectable:true},
  {id:'pt-BR',intl:'pt-BR',labelKey:'locale.pt-BR',selectable:true},
  {id:'es',intl:'es',labelKey:'locale.es',selectable:true},
  // Migrated from the legacy in-file `fr` dictionary. Partial catalog with
  // English fallback for missing keys; kept selectable so existing FR users
  // are not broken. Full parity can be added later without schema changes.
  {id:'fr-CA',intl:'fr-CA',labelKey:'locale.fr-CA',selectable:true,partial:true},
];

export const DEFAULT_LOCALE:AppLocale='en';
export const SELECTABLE_LOCALES=LOCALES.filter(l=>l.selectable).map(l=>l.id);
export const ALL_LOCALE_IDS=LOCALES.map(l=>l.id) as AppLocale[];

const byId=Object.fromEntries(LOCALES.map(l=>[l.id,l])) as Record<AppLocale,LocaleDefinition>;

export function isAppLocale(value:unknown):value is AppLocale{
  return typeof value==='string'&&Object.prototype.hasOwnProperty.call(byId,value);
}

/** Map legacy storage values (`fr`) and aliases onto registry ids. */
export function normalizeLocale(value:unknown):AppLocale|null{
  if(value==='fr'||value==='fr-ca'||value==='fr_CA')return 'fr-CA';
  if(value==='pt'||value==='pt-br'||value==='pt_BR')return 'pt-BR';
  if(value==='en-CA'||value==='en-ca'||value==='en_CA')return 'en';
  if(isAppLocale(value))return value;
  return null;
}

export function localeDef(locale:AppLocale):LocaleDefinition{
  return byId[locale]??byId.en;
}

export function intlTag(locale:AppLocale):string{
  return localeDef(locale).intl;
}

/**
 * Resolve Accept-Language / navigator.languages into an app locale.
 * Falls back to `en` when nothing matches a registered locale.
 */
export function resolveAcceptLanguage(header:string|null|undefined,available:readonly AppLocale[]=SELECTABLE_LOCALES):AppLocale{
  if(!header)return DEFAULT_LOCALE;
  const wanted=available.length?available:ALL_LOCALE_IDS;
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
