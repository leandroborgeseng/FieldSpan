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
  'nav.rates':'Trade codes & rates','nav.workspace':'Workspace','nav.dailyLogs':'Daily logs','nav.changeOrders':'Change orders',
  'nav.costCodes':'Cost codes','nav.jobCosting':'Job costing',
  'jc.title':'Job costing','jc.description':'Budget vs revised, committed and actual cost by cost code (CAD cents).',
  'jc.budgeted':'Budgeted','jc.revised':'Revised','jc.committed':'Committed','jc.actual':'Actual','jc.remaining':'Remaining',
  'jc.consumed':'Consumed','jc.projected':'Projected final','jc.alert':'Alert','jc.over':'Over budget','jc.warn':'Near limit (90%+)',
  'jc.ok':'On track','jc.noBudget':'No budget set for this project. Add cost codes with budgeted amounts to see variance.',
  'jc.noBudgetShort':'No budget set',
  'jc.export':'Export CSV','jc.codes':'Cost codes & budget','jc.panel':'Cost panel','jc.method':'Projection uses linear burn of actual cost from start to as-of, extrapolated to end date.',
  'jc.kpi':'Job cost alerts','jc.kpiDetail':'{n} projects near or over revised budget','jc.open':'Open job costing',
  'jc.delete':'Delete cost code','jc.deleteConfirm':'Delete this cost code? This cannot be undone. Codes with budget or linked records must be set to Inactive instead.',
  'jc.deleteHelp':'Only unused cost codes (no budget, timesheets, POs, material usage or change-order lines) can be deleted.',
  'empty.costCodes':'No cost codes yet. Add budget lines by category.',
  'action.delete':'Delete','action.deleted':'Deleted.',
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
  'empty.dailyLogs':'No daily logs yet. Capture today’s site report.',
  'empty.changeOrders':'No change orders yet. Create a draft to adjust the contract.',
  'empty.generic':'Nothing here yet.','site.title':'Site operations today','site.sub':'Crews, JHAs, tasks and deliveries for the worksite day.',
  'co.lines':'Line items','co.addLine':'Add line','co.removeLine':'Remove','co.cost':'Unit cost','co.price':'Unit price',
  'co.costTotal':'Cost total','co.priceTotal':'Price total','co.pdf':'Export PDF','co.attach':'Add attachment',
  'co.reject':'Reject','co.void':'Void','co.reason':'Decision reason','co.reasonRequired':'A reason is required to reject or void.',
  'co.offline':'Change orders require a network connection. Drafts are not queued offline.',
  'co.contract':'Contract value','co.original':'Original contract','co.approvedSum':'Approved change orders','co.revised':'Revised contract','co.history':'Value history',
  'daily.labour':'Labour from timesheets','daily.refreshLabour':'Refresh labour','daily.weatherFetch':'Fetch weather (Open-Meteo)',
  'daily.weatherOffline':'Weather is unavailable offline. Enter it manually.',
  'daily.weatherUnavailable':'Weather could not be fetched. Enter it manually.',
  'daily.pdf':'Export PDF','daily.close':'Close & sign','daily.reopen':'Reopen log','daily.signature':'Supervisor signature',
  'daily.photos':'Photos','daily.sections':'Site day sections',
  'conflict.title':'Needs attention','conflict.yours':'Your version','conflict.server':'Server version',
  'conflict.keep':'Keep mine','conflict.useServer':'Use server','conflict.duplicate':'Duplicate as new',
  'sync.pending':'Saved on this device — will sync when online','sync.queue':'Sync queue','sync.retry':'Retry sync',
  'refresh':'Refresh','lastUpdated':'Last updated {t}',
  'skip.content':'Skip to content',
  'palette.title':'Command palette','palette.placeholder':'Search or jump to…','palette.empty':'No matching commands','palette.close':'Close','palette.toggle':'Toggle palette',
  'shortcut.title':'Keyboard shortcuts','shortcut.palette':'Open command palette','shortcut.map':'Open this shortcut map','shortcut.esc':'Close dialogs','shortcut.goto':'Go to Overview / Timesheets / Projects / Approvals',
  'action.approve':'Approve','action.return':'Return for correction','action.open':'Open','action.new':'New',
  'action.markOrdered':'Mark as ordered','action.submit':'Submit','action.saved':'Saved.','action.statusUpdated':'Status updated.',
  'return.help':'Explain what needs to be corrected before resubmission.','return.reason':'Return reason','return.required':'A return reason is required.',
  'approvals.title':'Approval queue','approvals.description':'Submitted timesheets, purchase orders, JHAs, daily logs and change orders awaiting your decision.',
  'approvals.timesheets':'Timesheets','approvals.pos':'Purchase orders','approvals.jhas':'JHAs','approvals.dailyLogs':'Daily logs','approvals.changeOrders':'Change orders','approvals.allTimesheets':'All timesheets','approvals.all':'All',
  'approvals.empty':'Nothing waiting for approval','approvals.emptyHelp':'Submitted records will appear here.',
  'batch.bar':'Batch actions','batch.selected':'{n} selected','batch.clear':'Clear','batch.result':'{ok} succeeded · {failed} failed',
  'table.density':'Density','table.compact':'Compact','table.default':'Default','table.comfortable':'Comfortable',
  'table.columns':'Columns','table.search':'Search {name}…','table.filterStatus':'Filter by status','table.allStatuses':'All statuses',
  'table.shown':'shown','table.total':'total','table.prev':'Previous','table.next':'Next','table.selectAll':'Select all','table.selectRow':'Select row',
  'table.actions':'Actions','table.more':'More actions',
  'tasks.list':'List view','tasks.board':'Board view',
  'workflow.title':'Workflow','workflow.current':'Current status',
  'audit.timeline':'Decision history','audit.actor':'Actor','audit.fromTo':'From → to','audit.note':'Note',
  'state.noResults':'No results for “{q}”','state.clearFilters':'Clear filters','state.clearFiltersHelp':'Try a different filter or clear search.',
  'state.retry':'Try again','state.cached':'Showing saved data from {t}','state.notFound':'Page not found','state.notFoundHelp':'This page does not exist. Return to Overview.',
  'state.forbidden':'Page unavailable','state.forbiddenHelp':'This page is not available to your account.',
  'breadcrumb.aria':'Breadcrumb',
};

const fr:Dict={
  'nav.today':'Aujourd’hui','nav.time':'Heures','nav.tasks':'Tâches','nav.safety':'Sécurité','nav.more':'Plus',
  'nav.overview':'Vue d’ensemble','nav.site':'Opérations de chantier','nav.approvals':'File d’approbation','nav.projects':'Projets',
  'nav.timesheets':'Feuilles de temps','nav.weekly':'Résumé hebdomadaire','nav.board':'Tableau des tâches','nav.calendar':'Calendrier',
  'nav.workOrders':'Bons de travail','nav.incidents':'Incidents','nav.materialUsage':'Usage de matériaux','nav.materials':'Matériaux',
  'nav.procurement':'Approvisionnement','nav.suppliers':'Fournisseurs','nav.workforce':'Main-d’œuvre','nav.progress':'Avancement',
  'nav.financials':'Finances','nav.documents':'Documents','nav.insights':'Analyses','nav.settings':'Paramètres',
  'nav.users':'Comptes','nav.audit':'Journal d’audit','nav.schedule':'Échéancier','nav.locations':'Emplacements',
  'nav.clients':'Clients','nav.crews':'Équipes','nav.assignments':'Affectations','nav.qualifications':'Qualifications',
  'nav.rates':'Codes et taux','nav.workspace':'Espace de travail','nav.dailyLogs':'Journaux de chantier','nav.changeOrders':'Ordres de changement',
  'nav.costCodes':'Codes de coût','nav.jobCosting':'Coût de projet',
  'jc.title':'Coût de projet','jc.description':'Budget vs révisé, engagé et réel par code de coût (cents CAD).',
  'jc.budgeted':'Budgété','jc.revised':'Révisé','jc.committed':'Engagé','jc.actual':'Réel','jc.remaining':'À dépenser',
  'jc.consumed':'Consommé','jc.projected':'Projection finale','jc.alert':'Alerte','jc.over':'Dépassement','jc.warn':'Proche de la limite (90 %+)',
  'jc.ok':'Sous contrôle','jc.noBudget':'Aucun budget pour ce projet. Ajoutez des codes de coût avec montants budgétés pour voir l’écart.',
  'jc.noBudgetShort':'Aucun budget',
  'jc.export':'Exporter CSV','jc.codes':'Codes de coût et budget','jc.panel':'Tableau des coûts','jc.method':'La projection utilise la combustion linéaire du coût réel du début à la date du jour, extrapolée à la fin.',
  'jc.kpi':'Alertes de coût','jc.kpiDetail':'{n} projets proches ou au-delà du budget révisé','jc.open':'Ouvrir le coût de projet',
  'jc.delete':'Supprimer le code','jc.deleteConfirm':'Supprimer ce code de coût ? Irréversible. Les codes avec budget ou liens doivent passer à Inactif.',
  'jc.deleteHelp':'Seuls les codes inutilisés (sans budget, feuilles, BC, usage de matériaux ni postes d’OC) peuvent être supprimés.',
  'empty.costCodes':'Aucun code de coût. Ajoutez des lignes budgétaires par catégorie.',
  'action.delete':'Supprimer','action.deleted':'Supprimé.',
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
  'empty.dailyLogs':'Aucun journal de chantier. Saisissez le rapport du jour.',
  'empty.changeOrders':'Aucun ordre de changement. Créez un brouillon pour ajuster le contrat.',
  'empty.generic':'Rien pour l’instant.','site.title':'Opérations du chantier','site.sub':'Équipes, JHA, tâches et livraisons du jour.',
  'co.lines':'Postes','co.addLine':'Ajouter un poste','co.removeLine':'Retirer','co.cost':'Coût unitaire','co.price':'Prix unitaire',
  'co.costTotal':'Total coût','co.priceTotal':'Total prix','co.pdf':'Exporter PDF','co.attach':'Ajouter une pièce jointe',
  'co.reject':'Rejeter','co.void':'Annuler','co.reason':'Motif de décision','co.reasonRequired':'Un motif est obligatoire pour rejeter ou annuler.',
  'co.offline':'Les ordres de changement exigent une connexion. Les brouillons ne sont pas mis en file hors ligne.',
  'co.contract':'Valeur du contrat','co.original':'Contrat d’origine','co.approvedSum':'Ordres approuvés','co.revised':'Contrat révisé','co.history':'Historique de valeur',
  'daily.labour':'Main-d’œuvre des feuilles de temps','daily.refreshLabour':'Actualiser la main-d’œuvre','daily.weatherFetch':'Obtenir la météo (Open-Meteo)',
  'daily.weatherOffline':'La météo est indisponible hors ligne. Saisissez-la manuellement.',
  'daily.weatherUnavailable':'Impossible d’obtenir la météo. Saisissez-la manuellement.',
  'daily.pdf':'Exporter PDF','daily.close':'Clôturer et signer','daily.reopen':'Rouvrir le journal','daily.signature':'Signature du superviseur',
  'daily.photos':'Photos','daily.sections':'Sections du jour',
  'conflict.title':'Attention requise','conflict.yours':'Votre version','conflict.server':'Version serveur',
  'conflict.keep':'Garder la mienne','conflict.useServer':'Utiliser le serveur','conflict.duplicate':'Dupliquer',
  'sync.pending':'Enregistré sur cet appareil — sync à la reconnexion','sync.queue':'File de sync','sync.retry':'Réessayer',
  'refresh':'Actualiser','lastUpdated':'Dernière màj {t}',
  'skip.content':'Aller au contenu',
  'palette.title':'Palette de commandes','palette.placeholder':'Rechercher ou aller à…','palette.empty':'Aucune commande','palette.close':'Fermer','palette.toggle':'Basculer la palette',
  'shortcut.title':'Raccourcis clavier','shortcut.palette':'Ouvrir la palette','shortcut.map':'Ouvrir ce plan de raccourcis','shortcut.esc':'Fermer les dialogues','shortcut.goto':'Aller à Vue d’ensemble / Feuilles / Projets / Approbations',
  'action.approve':'Approuver','action.return':'Retourner pour correction','action.open':'Ouvrir','action.new':'Nouveau',
  'action.markOrdered':'Marquer comme commandé','action.submit':'Soumettre','action.saved':'Enregistré.','action.statusUpdated':'Statut mis à jour.',
  'return.help':'Expliquez ce qui doit être corrigé avant le renvoi.','return.reason':'Motif du retour','return.required':'Un motif de retour est obligatoire.',
  'approvals.title':'File d’approbation','approvals.description':'Feuilles de temps, bons de commande, AST, journaux et ordres de changement en attente de décision.',
  'approvals.timesheets':'Feuilles de temps','approvals.pos':'Bons de commande','approvals.jhas':'AST','approvals.dailyLogs':'Journaux','approvals.changeOrders':'Ordres de changement','approvals.allTimesheets':'Toutes les feuilles','approvals.all':'Tous',
  'approvals.empty':'Rien en attente d’approbation','approvals.emptyHelp':'Les enregistrements soumis apparaîtront ici.',
  'batch.bar':'Actions en lot','batch.selected':'{n} sélectionné(s)','batch.clear':'Effacer','batch.result':'{ok} réussis · {failed} échoués',
  'table.density':'Densité','table.compact':'Compacte','table.default':'Standard','table.comfortable':'Confortable',
  'table.columns':'Colonnes','table.search':'Rechercher {name}…','table.filterStatus':'Filtrer par statut','table.allStatuses':'Tous les statuts',
  'table.shown':'affichés','table.total':'total','table.prev':'Précédent','table.next':'Suivant','table.selectAll':'Tout sélectionner','table.selectRow':'Sélectionner la ligne',
  'table.actions':'Actions','table.more':'Plus d’actions',
  'tasks.list':'Vue liste','tasks.board':'Vue tableau',
  'workflow.title':'Flux de travail','workflow.current':'Statut actuel',
  'audit.timeline':'Historique des décisions','audit.actor':'Auteur','audit.fromTo':'De → vers','audit.note':'Note',
  'state.noResults':'Aucun résultat pour « {q} »','state.clearFilters':'Effacer les filtres','state.clearFiltersHelp':'Essayez un autre filtre ou effacez la recherche.',
  'state.retry':'Réessayer','state.cached':'Affichage des données enregistrées de {t}','state.notFound':'Page introuvable','state.notFoundHelp':'Cette page n’existe pas. Retournez à la vue d’ensemble.',
  'state.forbidden':'Page indisponible','state.forbiddenHelp':'Cette page n’est pas accessible avec votre compte.',
  'breadcrumb.aria':'Fil d’Ariane',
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
    RETURNED:{en:'Returned',fr:'Retourné'},REJECTED:{en:'Rejected',fr:'Rejeté'},VOID:{en:'Void',fr:'Annulé'},CLOSED:{en:'Closed',fr:'Clôturé'},IN_PROGRESS:{en:'In progress',fr:'En cours'},COMPLETE:{en:'Complete',fr:'Terminé'},
    OPEN:{en:'Open',fr:'Ouvert'},CANCELLED:{en:'Cancelled',fr:'Annulé'},PART_RECEIVED:{en:'Part received',fr:'Reçu partiellement'},
    RECEIVED:{en:'Received',fr:'Reçu'},ACTIVE:{en:'Active',fr:'Actif'},INACTIVE:{en:'Inactive',fr:'Inactif'},
    ORDERED:{en:'Ordered',fr:'Commandé'},ON_HOLD:{en:'On hold',fr:'En pause'},HIGH:{en:'High',fr:'Élevé'},
    MEDIUM:{en:'Medium',fr:'Moyen'},LOW:{en:'Low',fr:'Faible'},NORMAL:{en:'Normal',fr:'Normal'},
    CREATE:{en:'Created',fr:'Créé'},TRANSITION:{en:'Decision',fr:'Décision'},UPDATE:{en:'Updated',fr:'Mis à jour'},REOPEN:{en:'Reopened',fr:'Rouvert'},
    NONE:{en:'None',fr:'Aucun'},MANUAL:{en:'Manual',fr:'Manuel'},OPEN_METEO:{en:'Open-Meteo',fr:'Open-Meteo'},
    WEATHER:{en:'Weather',fr:'Météo'},MATERIAL:{en:'Material',fr:'Matériel'},LABOUR:{en:'Labour',fr:'Main-d’œuvre'},
    EQUIPMENT:{en:'Equipment',fr:'Équipement'},ACCESS:{en:'Access',fr:'Accès'},OTHER:{en:'Other',fr:'Autre'},
  };
  return map[status]?.[locale]??status.replaceAll('_',' ');
};
