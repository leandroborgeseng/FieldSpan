'use client';
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';

export type Locale='en'|'fr';
type Dict=Record<string,string>;

const en:Dict={
  'nav.today':'Today','nav.time':'Time','nav.tasks':'Tasks','nav.safety':'Safety','nav.more':'More',
  'nav.overview':'Overview','nav.site':'Site','nav.approvals':'Approvals','nav.projects':'Projects',
  'nav.timesheets':'Timesheets','nav.weekly':'Weekly summary','nav.board':'Task board','nav.calendar':'Work calendar',
  'nav.workOrders':'Work orders','nav.incidents':'Incidents','nav.materialUsage':'Material usage','nav.materials':'Materials',
  'nav.procurement':'Procurement','nav.suppliers':'Suppliers','nav.workforce':'Workforce','nav.progress':'Progress',
  'nav.financials':'Financials','nav.documents':'Documents','nav.insights':'Insights','nav.settings':'Settings',
  'nav.users':'User accounts','nav.audit':'Audit history','nav.schedule':'Project schedule','nav.locations':'Locations',
  'nav.clients':'Builders & clients','nav.crews':'Crews','nav.assignments':'Assignments','nav.qualifications':'Qualifications',
  'nav.rates':'Trade codes & rates',
  'status.online':'Online','status.offline':'Offline','status.syncing':'Syncing…','status.pending':'{n} pending',
  'status.attention':'{n} needs attention','status.synced':'Synced',
  'more.field':'Field work','more.office':'Office','more.account':'Account','more.search':'Search modules…',
  'more.signOut':'Sign out','more.language':'Language','more.syncQueue':'Sync queue',
  'install.title':'Install FieldSpan','install.body':'Quicker access on site — open like an app from your home screen.',
  'install.action':'Install','install.later':'Not now',
  'install.ios':'To install: tap Share, then Add to Home Screen.',
  'required':'* Required','saveDraft':'Save draft','submit':'Submit','cancel':'Cancel',
  'photo.take':'Take photo','photo.remove':'Remove photo','draft.local':'Draft saved on this device',
  'empty.timesheets':'No timesheets yet. Log today’s hours.','empty.tasks':'No tasks yet.','empty.safety':'No daily JHAs yet.',
  'empty.generic':'Nothing here yet.','site.title':'Site operations today','site.sub':'Crews, JHAs, tasks and deliveries for the worksite day.',
  'conflict.title':'Needs attention','conflict.yours':'Your version','conflict.server':'Server version',
  'conflict.keep':'Keep mine','conflict.useServer':'Use server','conflict.duplicate':'Duplicate as new',
  'sync.pending':'Saved on this device — will sync when online','sync.queue':'Sync queue','sync.retry':'Retry sync',
  'refresh':'Refresh','lastUpdated':'Last updated {t}',
};

const fr:Dict={
  'nav.today':'Aujourd’hui','nav.time':'Heures','nav.tasks':'Tâches','nav.safety':'Sécurité','nav.more':'Plus',
  'nav.overview':'Vue d’ensemble','nav.site':'Chantier','nav.approvals':'Approbations','nav.projects':'Projets',
  'nav.timesheets':'Feuilles de temps','nav.weekly':'Résumé hebdomadaire','nav.board':'Tableau des tâches','nav.calendar':'Calendrier',
  'nav.workOrders':'Bons de travail','nav.incidents':'Incidents','nav.materialUsage':'Usage de matériaux','nav.materials':'Matériaux',
  'nav.procurement':'Approvisionnement','nav.suppliers':'Fournisseurs','nav.workforce':'Main-d’œuvre','nav.progress':'Avancement',
  'nav.financials':'Finances','nav.documents':'Documents','nav.insights':'Analyses','nav.settings':'Paramètres',
  'nav.users':'Comptes','nav.audit':'Journal d’audit','nav.schedule':'Échéancier','nav.locations':'Emplacements',
  'nav.clients':'Clients','nav.crews':'Équipes','nav.assignments':'Affectations','nav.qualifications':'Qualifications',
  'nav.rates':'Codes et taux',
  'status.online':'En ligne','status.offline':'Hors ligne','status.syncing':'Sync…','status.pending':'{n} en attente',
  'status.attention':'{n} à traiter','status.synced':'Synchronisé',
  'more.field':'Travail de chantier','more.office':'Bureau','more.account':'Compte','more.search':'Rechercher…',
  'more.signOut':'Se déconnecter','more.language':'Langue','more.syncQueue':'File de sync',
  'install.title':'Installer FieldSpan','install.body':'Accès plus rapide sur le chantier — comme une application.',
  'install.action':'Installer','install.later':'Pas maintenant',
  'install.ios':'Pour installer : touchez Partager, puis Sur l’écran d’accueil.',
  'required':'* Obligatoire','saveDraft':'Brouillon','submit':'Envoyer','cancel':'Annuler',
  'photo.take':'Prendre une photo','photo.remove':'Retirer la photo','draft.local':'Brouillon enregistré sur cet appareil',
  'empty.timesheets':'Aucune feuille de temps. Enregistrez les heures d’aujourd’hui.','empty.tasks':'Aucune tâche.','empty.safety':'Aucun JHA quotidien.',
  'empty.generic':'Rien pour l’instant.','site.title':'Opérations du chantier','site.sub':'Équipes, JHA, tâches et livraisons du jour.',
  'conflict.title':'Attention requise','conflict.yours':'Votre version','conflict.server':'Version serveur',
  'conflict.keep':'Garder la mienne','conflict.useServer':'Utiliser le serveur','conflict.duplicate':'Dupliquer',
  'sync.pending':'Enregistré sur cet appareil — sync à la reconnexion','sync.queue':'File de sync','sync.retry':'Réessayer',
  'refresh':'Actualiser','lastUpdated':'Dernière màj {t}',
};

const dicts:{en:Dict;fr:Dict}={en,fr};
const Ctx=createContext<{locale:Locale;t:(k:string,vars?:Record<string,string|number>)=>string;setLocale:(l:Locale)=>void}>({locale:'en',t:k=>k,setLocale:()=>{}});

export function I18nProvider({children,initial='en'}:{children:ReactNode;initial?:Locale}){
  const [locale,setLocaleState]=useState<Locale>(initial);
  useEffect(()=>{
    const saved=typeof window!=='undefined'?localStorage.getItem('fs-locale'):null;
    if(saved==='en'||saved==='fr')setLocaleState(saved);
  },[]);
  useEffect(()=>{
    if(typeof document!=='undefined')document.documentElement.lang=locale==='fr'?'fr-CA':'en-CA';
    localStorage.setItem('fs-locale',locale);
  },[locale]);
  const value=useMemo(()=>({
    locale,
    setLocale:(l:Locale)=>setLocaleState(l),
    t:(k:string,vars?:Record<string,string|number>)=>{
      let s=dicts[locale][k]??dicts.en[k]??k;
      if(vars)for(const [a,b] of Object.entries(vars))s=s.replaceAll('{'+a+'}',String(b));
      return s;
    },
  }),[locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useI18n=()=>useContext(Ctx);
export const statusLabel=(status:string,locale:Locale)=>{
  const map:Record<string,{en:string;fr:string}>={
    DRAFT:{en:'Draft',fr:'Brouillon'},SUBMITTED:{en:'Submitted',fr:'Soumis'},APPROVED:{en:'Approved',fr:'Approuvé'},
    RETURNED:{en:'Returned',fr:'Retourné'},IN_PROGRESS:{en:'In progress',fr:'En cours'},COMPLETE:{en:'Complete',fr:'Terminé'},
    OPEN:{en:'Open',fr:'Ouvert'},CANCELLED:{en:'Cancelled',fr:'Annulé'},PART_RECEIVED:{en:'Part received',fr:'Reçu partiellement'},
    RECEIVED:{en:'Received',fr:'Reçu'},ACTIVE:{en:'Active',fr:'Actif'},INACTIVE:{en:'Inactive',fr:'Inactif'},
    ORDERED:{en:'Ordered',fr:'Commandé'},ON_HOLD:{en:'On hold',fr:'En pause'},HIGH:{en:'High',fr:'Élevé'},
    MEDIUM:{en:'Medium',fr:'Moyen'},LOW:{en:'Low',fr:'Faible'},NORMAL:{en:'Normal',fr:'Normal'},
  };
  return map[status]?.[locale]??status.replaceAll('_',' ');
};
