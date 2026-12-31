'use client';
import {useState,useEffect,type FormEvent} from 'react';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {LayoutDashboard,Building2,Users,Clock3,ClipboardList,Boxes,ShoppingCart,ShieldCheck,TrendingUp,FolderOpen,Wallet,Settings,LogOut,Menu,X,ChevronDown,ChevronRight,CheckCircle2,PanelLeftClose,BarChart3,KeyRound,Search,NotebookPen} from 'lucide-react';
import {isResource,resources,human} from '@fieldspan/domain';
import {api,post,message,ApiError,type Actor} from './api';
import {Logo,Button,Loading,ErrorBox,Empty} from './ui';
import {RecordList,RecordEditor,ApprovalsPage} from './record-pages';
import {OverviewPage,FinancePage,SettingsPage,UsersPage,AuditPage,SummaryPage,CalendarPage,SchedulePage,SiteOperationsPage} from './workspace-pages';
import {JobCostingPage} from './job-costing-page';
import {bottomNavFor,moreItemsFor,pageTitleKey} from './nav';
import {I18nProvider,useI18n,statusLabel} from './i18n';
import {LanguageSelect} from './language-select';
import {ConnectionChip} from './offline/status';
import {clearUserOfflineData,listOutbox,updateOutbox} from './offline/db';
import {flushOutbox,resolveConflict,subscribeSync} from './offline/sync';
import {InstallPrompt} from './install-prompt';
import {CommandPalette,ShortcutsMap} from './command-palette';

const ACTOR_CACHE_KEY='fs-actor-cache';
function readCachedActor():Actor|null{
 try{const raw=localStorage.getItem(ACTOR_CACHE_KEY);return raw?JSON.parse(raw) as Actor:null;}catch{return null;}
}
function writeCachedActor(actor:Actor|null){
 try{if(actor)localStorage.setItem(ACTOR_CACHE_KEY,JSON.stringify(actor));else localStorage.removeItem(ACTOR_CACHE_KEY);}catch{/* ignore */}
}

type NavItem={label:string;labelKey?:string;path:string;icon:typeof LayoutDashboard;roles?:string[];children?:{label:string;labelKey?:string;path:string;roles?:string[]}[]};
const managers=['ADMIN','MANAGER'];const admins=['ADMIN'];
const nav:NavItem[]=[
 {label:'Overview',labelKey:'nav.overview',path:'/',icon:LayoutDashboard,children:[{label:'Site operations',labelKey:'nav.site',path:'/site'}]},
 {label:'Projects',labelKey:'nav.projects',path:'/projects',icon:Building2,children:[{label:'Project schedule',labelKey:'nav.schedule',path:'/schedule'},{label:'Buildings, floors & units',labelKey:'nav.locations',path:'/locations'},{label:'Builders & clients',labelKey:'nav.clients',path:'/clients',roles:managers},{label:'Change orders',labelKey:'nav.changeOrders',path:'/change-orders',roles:managers},{label:'Cost codes',labelKey:'nav.costCodes',path:'/cost-codes',roles:managers},{label:'Job costing',labelKey:'nav.jobCosting',path:'/job-costing',roles:managers}]},
 {label:'Workforce',labelKey:'nav.workforce',path:'/workers',icon:Users,roles:managers,children:[{label:'Crews',labelKey:'nav.crews',path:'/crews'},{label:'Assignments',labelKey:'nav.assignments',path:'/assignments'},{label:'Qualifications',labelKey:'nav.qualifications',path:'/qualifications'}]},
 {label:'Timesheets',labelKey:'nav.timesheets',path:'/timesheets',icon:Clock3,children:[{label:'Weekly summary',labelKey:'nav.weekly',path:'/weekly'},{label:'Approval queue',labelKey:'nav.approvals',path:'/approvals',roles:managers}]},
 {label:'Tasks & planning',labelKey:'nav.tasks',path:'/tasks',icon:ClipboardList,children:[{label:'Task board',labelKey:'nav.board',path:'/board'},{label:'Work calendar',labelKey:'nav.calendar',path:'/calendar'},{label:'Work orders',labelKey:'nav.workOrders',path:'/work-orders'}]},
 {label:'Materials',labelKey:'nav.materials',path:'/materials',icon:Boxes,roles:managers,children:[{label:'Trade codes & rates',labelKey:'nav.rates',path:'/rates'},{label:'Material usage',labelKey:'nav.materialUsage',path:'/material-usage'}]},
 {label:'Procurement',labelKey:'nav.procurement',path:'/purchase-orders',icon:ShoppingCart,roles:managers,children:[{label:'Suppliers',labelKey:'nav.suppliers',path:'/suppliers'}]},
 {label:'Safety & JHA',labelKey:'nav.safety',path:'/safety',icon:ShieldCheck,children:[{label:'Incidents',labelKey:'nav.incidents',path:'/incidents',roles:managers}]},
 {label:'Daily logs',labelKey:'nav.dailyLogs',path:'/daily-logs',icon:NotebookPen},
 {label:'Progress',labelKey:'nav.progress',path:'/progress',icon:TrendingUp,roles:managers},
 {label:'Financials',labelKey:'nav.financials',path:'/finance',icon:Wallet,roles:managers},
 {label:'Documents',labelKey:'nav.documents',path:'/documents',icon:FolderOpen},
 {label:'Insights',labelKey:'nav.insights',path:'/insights',icon:BarChart3,roles:managers},
 {label:'Settings',labelKey:'nav.settings',path:'/settings',icon:Settings,children:[{label:'User accounts',labelKey:'nav.users',path:'/users',roles:admins},{label:'Audit history',labelKey:'nav.audit',path:'/audit',roles:admins}]},
];

function crumbFor(path:string,t:(k:string)=>string):{href?:string;label:string}[]{
 const parts=path.split('/').filter(Boolean);
 const crumbs: {href?:string;label:string}[]=[{href:'/',label:t('nav.workspace')}];
 if(!parts.length){crumbs.push({label:t('nav.overview')});return crumbs;}
 const root=parts[0];
 const map:Record<string,string>={
  site:'nav.site',projects:'nav.projects',workers:'nav.workforce',timesheets:'nav.timesheets',weekly:'nav.weekly',approvals:'nav.approvals',
  tasks:'nav.tasks',board:'nav.board',calendar:'nav.calendar','work-orders':'nav.workOrders',materials:'nav.materials',rates:'nav.rates',
  'material-usage':'nav.materialUsage','purchase-orders':'nav.procurement',suppliers:'nav.suppliers',safety:'nav.safety',incidents:'nav.incidents',
  progress:'nav.progress',finance:'nav.financials',documents:'nav.documents',insights:'nav.insights',settings:'nav.settings',users:'nav.users',
  audit:'nav.audit',schedule:'nav.schedule',locations:'nav.locations',clients:'nav.clients',crews:'nav.crews',assignments:'nav.assignments',
  qualifications:'nav.qualifications','daily-logs':'nav.dailyLogs','change-orders':'nav.changeOrders',
 };
 if(root==='approvals'){crumbs.push({href:'/timesheets',label:t('nav.timesheets')},{label:t('nav.approvals')});return crumbs;}
 if(root==='job-costing'){crumbs.push({href:'/projects',label:t('nav.projects')},{label:t('nav.jobCosting')});return crumbs;}
 if(map[root]){
  const href=isResource(root)?'/'+root:'/'+root;
  crumbs.push({href:parts[1]?href:undefined,label:t(map[root])});
 }
 if(parts[1]==='new')crumbs.push({label:t('action.new')});
 else if(parts[1])crumbs.push({label:human(parts[1].slice(0,12))+'…'});
 return crumbs;
}

function Login({onLogin}:{onLogin:()=>Promise<void>}){
 const {t,translateError}=useI18n();
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [error,setError]=useState('');const [loading,setLoading]=useState(false);
 async function login(e:FormEvent){e.preventDefault();setLoading(true);setError('');try{await post('/auth/login',{email,password});await onLogin()}catch(e){setError(e instanceof ApiError?translateError(e.code,e.message):message(e))}finally{setLoading(false)}}
 return <main className="login-layout"><div className="login-brand-side"><Logo light/><div className="login-story"><div className="blueprint"><div/><div/><div/><div/><div/><div/><div/><div/><div/></div><span className="login-eyebrow"><span/> {t('login.eyebrow')}</span><h1>{t('login.headline1')}<br/>{t('login.headline2')}</h1><p>{t('login.sub')}</p><div className="login-features"><span><CheckCircle2/> {t('login.feature.visibility')}</span><span><CheckCircle2/> {t('login.feature.field')}</span><span><CheckCircle2/> {t('login.feature.approvals')}</span></div></div><small>{t('login.tagline')}</small></div><div className="login-main"><div className="login-form"><Logo/><h2>{t('login.welcome')}</h2><p>{t('login.signInSub')}</p><ErrorBox error={error}/><form onSubmit={login}><label>{t('login.email')}<input type="email" required autoComplete="username" placeholder="you@company.ca" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{t('login.password')}<input type="password" required autoComplete="current-password" placeholder={t('login.passwordPlaceholder')} value={password} onChange={e=>setPassword(e.target.value)}/></label><Button type="submit" disabled={loading}>{loading?t('login.signingIn'):t('login.submit')}<ChevronRight size={18}/></Button></form><p className="login-help">{t('login.needAccess')}</p><div className="login-foot"><label className="lang-inline">{t('locale.label')}<LanguageSelect persist={false}/></label><span><KeyRound size={15}/> {t('login.secure')}</span></div></div></div></main>;
}

function MorePage({actor,onLogout}:{actor:Actor;onLogout:()=>void}){
 const {t,locale}=useI18n();
 const router=useRouter();
 const [q,setQ]=useState('');
 const [queue,setQueue]=useState<Awaited<ReturnType<typeof listOutbox>>>([]);
 useEffect(()=>{
  if(typeof window!=='undefined'&&window.matchMedia('(min-width:1024px)').matches){router.replace('/');}
 },[router]);
 useEffect(()=>{listOutbox().then(setQueue).catch(()=>setQueue([]));const u=subscribeSync(()=>{listOutbox().then(setQueue).catch(()=>{});});return ()=>{u();};},[]);
 const items=moreItemsFor(actor.role).filter(i=>!q||t(i.labelKey).toLowerCase().includes(q.toLowerCase()));
 const groups=['field','office','account'] as const;
 return <div className="more-page"><div className="page-heading"><div><h1>{t('nav.more')}</h1><p>{actor.name} · {statusLabel(actor.role,locale)}</p></div></div>
  <div className="search"><Search size={18}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder={t('more.search')} aria-label={t('more.search')}/></div>
  {queue.length>0&&<section className="panel"><div className="panel-heading"><div><h2>{t('more.syncQueue')}</h2></div><Button size="sm" variant="outline" onClick={()=>void flushOutbox().then(()=>listOutbox().then(setQueue))}>{t('sync.now')}</Button></div>
   <ul className="mobile-card-list" style={{display:'flex'}}>{queue.map(item=><li key={item.id} className="mobile-card"><div className="mobile-card-row1"><strong>{statusLabel(item.resource,locale)} · {item.op}</strong><span className={'sync-badge '+item.status}>{item.status}</span></div>
    {item.status==='conflict'&&<div className="field-actions"><Button size="sm" onClick={()=>void resolveConflict(item.id,'keep').then(()=>listOutbox().then(setQueue))}>{t('conflict.keep')}</Button><Button size="sm" variant="outline" onClick={()=>void resolveConflict(item.id,'server').then(()=>listOutbox().then(setQueue))}>{t('conflict.useServer')}</Button><Button size="sm" variant="ghost" onClick={()=>void resolveConflict(item.id,'duplicate').then(()=>listOutbox().then(setQueue))}>{t('conflict.duplicate')}</Button></div>}
    {item.status==='failed'&&<div className="field-actions"><Button size="sm" onClick={()=>void updateOutbox(item.id,{status:'pending',lastError:undefined}).then(()=>flushOutbox()).then(()=>listOutbox().then(setQueue))}>{t('sync.retry')}</Button></div>}
    {item.lastError&&<small className="muted">{item.lastError}</small>}</li>)}</ul></section>}
  <div className="more-groups">{groups.map(g=>{const list=items.filter(i=>i.group===g);if(!list.length)return null;return <div className="more-group" key={g}><h2>{t('more.'+g)}</h2>{list.map(i=>{const Icon=i.icon;return <Link key={i.path} href={i.path} className="more-link"><Icon size={20}/><span>{t(i.labelKey)}</span><ChevronRight size={18} style={{marginLeft:'auto'}}/></Link>})}</div>})}</div>
  <section className="panel"><label>{t('more.language')}<LanguageSelect/></label>
   <p className="muted">{t('locale.help')}</p>
   <div className="form-footer" style={{display:'flex'}}><Button variant="outline" onClick={onLogout}><LogOut size={18}/>{t('more.signOut')}</Button></div></section></div>;
}

function Shell({actor,children,onLogout}:{actor:Actor;children:React.ReactNode;onLogout:()=>void}){
 const path=usePathname();const {t,locale}=useI18n();
 const [mobile,setMobile]=useState(false);const [collapsed,setCollapsed]=useState(false);
 const [expanded,setExpanded]=useState<Record<string,boolean>>({});
 const [paletteOpen,setPaletteOpen]=useState(false);
 const [shortcutsOpen,setShortcutsOpen]=useState(false);
 const router=useRouter();
 useEffect(()=>{setMobile(false);},[path]);
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{
   const target=e.target as HTMLElement|null;
   const typing=!!target&&(target.tagName==='INPUT'||target.tagName==='TEXTAREA'||target.tagName==='SELECT'||target.isContentEditable);
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setPaletteOpen(v=>!v);return;}
   if(!typing&&e.key==='?'&&!e.metaKey&&!e.ctrlKey&&!e.altKey){e.preventDefault();setShortcutsOpen(true);}
   if(!typing&&e.key==='g'){
    const once=(ev:KeyboardEvent)=>{
     window.removeEventListener('keydown',once,true);
     const map:Record<string,string>={o:'/',t:'/timesheets',p:'/projects',a:'/approvals'};
     const dest=map[ev.key.toLowerCase()];if(dest){ev.preventDefault();router.push(dest);}
    };
    window.addEventListener('keydown',once,true);
    setTimeout(()=>window.removeEventListener('keydown',once,true),800);
   }
  };
  window.addEventListener('keydown',onKey);
  return ()=>window.removeEventListener('keydown',onKey);
 },[router]);
 const active=(p:string)=>p==='/'?path==='/'||path==='':path===p||path.startsWith(p+'/');
 const allowed=(roles?:string[])=>!roles||roles.includes(actor.role);
 const name=actor.name.split(' ').map(n=>n[0]).slice(0,2).join('').toUpperCase();
 const bottom=bottomNavFor(actor.role);
 const crumbs=crumbFor(path,t);
 return <div className={'app-shell '+(collapsed?'collapsed':'')}>
  <a className="skip-link" href="#main-content">{t('skip.content')}</a>
  {mobile&&<button className="mobile-overlay" aria-label={t('aria.closeNav')} onClick={()=>setMobile(false)}/>}
  <aside className={'sidebar '+(mobile?'mobile-open':'')}>
   <div className="sidebar-brand"><Link href="/" aria-label={t('aria.home')}><Logo light/></Link><button aria-label={t('aria.collapseNav')} className="collapse-button" onClick={()=>setCollapsed(v=>!v)}><PanelLeftClose size={19}/></button><button aria-label={t('aria.closeMenu')} className="mobile-close" onClick={()=>setMobile(false)}><X size={20}/></button></div>
   <div className="workspace-chip"><span className="workspace-avatar">{actor.organisation.name[0]}</span><span><b>{actor.organisation.name}</b><small>{t('aria.canadaCad')}</small></span></div>
   <div className="nav-scroll"><div className="nav-caption">{t('aria.workspace')}</div>{nav.filter(n=>allowed(n.roles)).map(n=>{const Icon=n.icon;const children=n.children?.filter(c=>allowed(c.roles))??[];const selected=active(n.path)||children.some(c=>active(c.path));const open=expanded[n.path]??selected;const label=n.labelKey?t(n.labelKey):n.label;return <div key={n.path} className="nav-group"><div className={'nav-line '+(selected?'nav-active':'')}><Link href={n.path} title={label}><Icon size={19}/><span>{label}</span></Link>{children.length>0&&<button aria-label={(open?t('aria.collapseNav')+' ':t('aria.expandNav')+' ')+label} onClick={()=>setExpanded(x=>({...x,[n.path]:!open}))}>{open?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</button>}</div>{children.length>0&&open&&!collapsed&&<div className="nav-sub">{children.map(c=><Link key={c.path} href={c.path} className={active(c.path)?'sub-active':''}>{c.labelKey?t(c.labelKey):c.label}</Link>)}</div>}</div>})}</div>
   <div className="sidebar-footer"><div className="profile-avatar">{name}</div><div className="profile-text"><b>{actor.name}</b><small>{statusLabel(actor.role,locale)}</small></div><button aria-label={t('aria.signOut')} title={t('more.signOut')} onClick={onLogout}><LogOut size={19}/></button></div>
  </aside>
  <div className="main-area">
   <header className="topbar">
    <div className="topbar-left">
     <button className="mobile-menu" aria-label={t('aria.openNav')} onClick={()=>setMobile(true)}><Menu size={24}/></button>
     <nav className="breadcrumb" aria-label={t('breadcrumb.aria')}>
      {crumbs.map((c,i)=><span key={i} className="crumb">{i>0&&<ChevronRight size={14} aria-hidden/>}{c.href&&i<crumbs.length-1?<Link href={c.href}>{c.label}</Link>:<strong aria-current={i===crumbs.length-1?'page':undefined}>{c.label}</strong>}</span>)}
     </nav>
    </div>
    <div className="topbar-center desktop-only-search">
     <button type="button" className="palette-trigger" onClick={()=>setPaletteOpen(true)}><Search size={16}/> <span>{t('palette.placeholder')}</span> <kbd>⌘K</kbd></button>
    </div>
    <div className="topbar-right desktop-lang"><LanguageSelect/><ConnectionChip hideWhenOnline/><Link className="top-avatar" href="/settings" title={t('aria.account')}>{name}</Link></div>
   </header>
   <main id="main-content" className="page-content" tabIndex={-1}>{children}</main>
   <nav className="mobile-bottom" aria-label={t('aria.primaryNav')}>{bottom.map(({key,labelKey,path:p,icon:I})=><Link href={p} className={active(p)||(key==='more'&&path.startsWith('/more'))?'active':''} key={key}><I size={24}/><span>{t(labelKey)}</span></Link>)}</nav>
   <InstallPrompt/>
  </div>
  <CommandPalette actor={actor} open={paletteOpen} onOpenChange={setPaletteOpen} onShowShortcuts={()=>setShortcutsOpen(true)}/>
  <ShortcutsMap open={shortcutsOpen} onClose={()=>setShortcutsOpen(false)}/>
 </div>;
}

export function Fieldspan(){
 const [actor,setActor]=useState<Actor|null>(null);const [initial,setInitial]=useState(true);const [error,setError]=useState('');
 const path=usePathname();const router=useRouter();
 async function load(){
  const cached=readCachedActor();
  // Prefer cached session immediately when offline so PWA shell stays usable.
  if(typeof navigator!=='undefined'&&!navigator.onLine&&cached){
   setActor(cached);setError('');setInitial(false);return;
  }
  try{
   const me=await api<Actor>('/auth/me');
   setActor(me);writeCachedActor(me);setError('');
  }catch(e){
   if(e instanceof ApiError&&e.status===401){
    writeCachedActor(null);setActor(null);setError('');
   }else{
    if(cached){setActor(cached);setError('');}
    else{setActor(null);setError(message(e));}
   }
  }finally{setInitial(false);}
 }
 useEffect(()=>{void load()},[]);
 useEffect(()=>{
  const onOffline=()=>{
   const cached=readCachedActor();
   if(cached){setActor(cached);setInitial(false);}
  };
  window.addEventListener('offline',onOffline);
  return ()=>window.removeEventListener('offline',onOffline);
 },[]);
 useEffect(()=>{
  if(typeof navigator==='undefined'||!('serviceWorker' in navigator))return;
  const onMsg=(e:MessageEvent)=>{if(e.data?.type==='FS_SYNC')void flushOutbox();};
  navigator.serviceWorker.addEventListener('message',onMsg);
  return ()=>navigator.serviceWorker.removeEventListener('message',onMsg);
 },[]);
 async function logout(){
  try{
   await post('/auth/logout',{});
   await clearUserOfflineData();
   writeCachedActor(null);
   setActor(null);router.replace('/');
  }catch(e){setError(message(e))}
 }
 return <I18nProvider accountLocale={actor?.locale??null}>
  {initial?<div className="splash"><Logo/><Loading/></div>:!actor?<>{error&&<div className="global-error"><ErrorBox error={error}/></div>}<Login onLogin={load}/></>:<AuthedApp actor={actor} error={error} path={path} onLogout={logout} refresh={load}/>}
 </I18nProvider>;
}

function AuthedApp({actor,error,path,onLogout,refresh}:{actor:Actor;error:string;path:string;onLogout:()=>void;refresh:()=>Promise<void>}){
 const {t}=useI18n();
 const parts=path.split('/').filter(Boolean);const root=parts[0]??'';let page:React.ReactNode;
 const manager=actor.role!=='WORKER';
 if(root==='more')page=<MorePage actor={actor} onLogout={onLogout}/>;
 else if(!root)page=<OverviewPage actor={actor}/>;
 else if(root==='site')page=<SiteOperationsPage actor={actor}/>;
 else if(root==='finance'&&manager)page=<FinancePage/>;
 else if(root==='insights'&&manager)page=<OverviewPage actor={actor} insights/>;
 else if(root==='settings')page=<SettingsPage actor={actor} refresh={refresh}/>;
 else if(root==='users'&&actor.role==='ADMIN')page=<UsersPage/>;
 else if(root==='audit'&&actor.role==='ADMIN')page=<AuditPage/>;
 else if(root==='approvals'&&manager)page=<ApprovalsPage actor={actor}/>;
 else if(root==='job-costing'&&manager)page=<JobCostingPage actor={actor} projectId={parts[1]}/>;
 else if(root==='weekly')page=<SummaryPage/>;
 else if(root==='calendar')page=<CalendarPage/>;
 else if(root==='schedule')page=<SchedulePage/>;
 else if(root==='board')page=<RecordList key="board" resource="tasks" actor={actor} defaultBoard/>;
 else if(isResource(root)&&(manager||resources[root].worker||root==='workers'||root==='daily-logs'||root==='change-orders'))page=parts[1]?<RecordEditor key={path} resource={root} id={parts[1]==='new'?null:parts[1]} actor={actor}/>:<RecordList key={root} resource={root} actor={actor}/>;
 else if(root)page=<Empty title={t('state.notFound')} description={t('state.notFoundHelp')} action={<Button asChild variant="outline"><Link href="/">{t('nav.overview')}</Link></Button>}/>;
 else page=<Empty title={t('state.forbidden')} description={t('state.forbiddenHelp')}/>;
 return <Shell actor={actor} onLogout={onLogout}><ErrorBox error={error}/>{page}</Shell>;
}
