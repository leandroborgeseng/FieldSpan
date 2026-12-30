'use client';
import {useState,useEffect,type FormEvent} from 'react';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {LayoutDashboard,Building2,Users,Clock3,ClipboardList,HardHat,Boxes,ShoppingCart,ShieldCheck,TrendingUp,FolderOpen,Wallet,Settings,LogOut,Menu,X,ChevronDown,ChevronRight,BriefcaseBusiness,CheckCircle2,Layers,PanelLeftClose,BarChart3,KeyRound,AlertCircle} from 'lucide-react';
import {isResource,resources,human,type ResourceKey} from '@fieldspan/domain';
import {api,post,message,ApiError,type Actor} from './api';
import {Logo,Button,Loading,ErrorBox,Empty} from './ui';
import {RecordList,RecordEditor} from './record-pages';
import {OverviewPage,FinancePage,SettingsPage,UsersPage,AuditPage,SummaryPage,CalendarPage,SchedulePage} from './workspace-pages';

type NavItem={label:string;path:string;icon:typeof LayoutDashboard;roles?:string[];children?:{label:string;path:string;roles?:string[]}[]};
const managers=['ADMIN','MANAGER'];const admins=['ADMIN'];
const nav:NavItem[]=[
 {label:'Overview',path:'/',icon:LayoutDashboard,children:[{label:'Site operations',path:'/site'}]},
 {label:'Projects',path:'/projects',icon:Building2,children:[{label:'Project schedule',path:'/schedule'},{label:'Buildings, floors & units',path:'/locations'},{label:'Builders & clients',path:'/clients',roles:managers}]},
 {label:'Workforce',path:'/workers',icon:Users,roles:managers,children:[{label:'Crews',path:'/crews'},{label:'Assignments',path:'/assignments'},{label:'Qualifications',path:'/qualifications'}]},
 {label:'Timesheets',path:'/timesheets',icon:Clock3,children:[{label:'Weekly summary',path:'/weekly'},{label:'Approval queue',path:'/approvals',roles:managers}]},
 {label:'Tasks & planning',path:'/tasks',icon:ClipboardList,children:[{label:'Task board',path:'/board'},{label:'Work calendar',path:'/calendar'},{label:'Work orders',path:'/work-orders'}]},
 {label:'Materials',path:'/materials',icon:Boxes,roles:managers,children:[{label:'Trade codes & rates',path:'/rates'},{label:'Material usage',path:'/material-usage'}]},
 {label:'Procurement',path:'/purchase-orders',icon:ShoppingCart,roles:managers,children:[{label:'Suppliers',path:'/suppliers'}]},
 {label:'Safety & JHA',path:'/safety',icon:ShieldCheck,children:[{label:'Incidents',path:'/incidents',roles:managers}]},
 {label:'Progress',path:'/progress',icon:TrendingUp,roles:managers},
 {label:'Financials',path:'/finance',icon:Wallet,roles:managers},
 {label:'Documents',path:'/documents',icon:FolderOpen},
 {label:'Insights',path:'/insights',icon:BarChart3,roles:managers},
 {label:'Settings',path:'/settings',icon:Settings,children:[{label:'User accounts',path:'/users',roles:admins},{label:'Audit history',path:'/audit',roles:admins}]},
];
function Login({onLogin}:{onLogin:()=>Promise<void>}){
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [error,setError]=useState('');const [loading,setLoading]=useState(false);
 async function login(e:FormEvent){e.preventDefault();setLoading(true);setError('');try{await post('/auth/login',{email,password});await onLogin()}catch(e){setError(message(e))}finally{setLoading(false)}}
 return <main className="login-layout"><div className="login-brand-side"><Logo light/><div className="login-story"><div className="blueprint"><div/><div/><div/><div/><div/><div/><div/><div/><div/></div><span className="login-eyebrow"><span/> CONSTRUCTION OPERATIONS</span><h1>Built for the<br/>work ahead.</h1><p>Connect the office and the jobsite. Track work, manage teams and make every hour count.</p><div className="login-features"><span><CheckCircle2/> Project visibility</span><span><CheckCircle2/> Field-ready workflows</span><span><CheckCircle2/> Clear approvals</span></div></div><small>Fieldspan · Construction operations for Canada</small></div><div className="login-main"><div className="login-form"><Logo/><h2>Welcome back</h2><p>Sign in to your Fieldspan workspace.</p><ErrorBox error={error}/><form onSubmit={login}><label>Work email<input type="email" required autoComplete="username" placeholder="you@company.ca" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" required autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)}/></label><Button type="submit" disabled={loading}>{loading?'Signing in…':'Sign in'}<ChevronRight size={18}/></Button></form><p className="login-help">Need access? Contact your workspace administrator.</p><div className="login-foot"><span>English (Canada)</span><span><KeyRound size={15}/> Secure sign-in</span></div></div></div></main>;
}
function Shell({actor,children,onLogout}:{actor:Actor;children:React.ReactNode;onLogout:()=>void}){
 const path=usePathname();const [mobile,setMobile]=useState(false);const [collapsed,setCollapsed]=useState(false);
 const [expanded,setExpanded]=useState<Record<string,boolean>>({});
 useEffect(()=>{setMobile(false);},[path]);
 const active=(p:string)=>p==='/'?path==='/':path===p||path.startsWith(p+'/');
 const allowed=(roles?:string[])=>!roles||roles.includes(actor.role);
 const name=actor.name.split(' ').map(n=>n[0]).slice(0,2).join('').toUpperCase();
 const activeRoot=nav.find(n=>active(n.path)||n.children?.some(c=>active(c.path)));
 return <div className={'app-shell '+(collapsed?'collapsed':'')}>{mobile&&<button className="mobile-overlay" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}<aside className={'sidebar '+(mobile?'mobile-open':'')}><div className="sidebar-brand"><Link href="/"><Logo light/></Link><button aria-label="Collapse navigation" className="collapse-button" onClick={()=>setCollapsed(v=>!v)}><PanelLeftClose size={19}/></button><button aria-label="Close menu" className="mobile-close" onClick={()=>setMobile(false)}><X size={20}/></button></div><div className="workspace-chip"><span className="workspace-avatar">{actor.organisation.name[0]}</span><span><b>{actor.organisation.name}</b><small>Canada · CAD</small></span></div><div className="nav-scroll"><div className="nav-caption">WORKSPACE</div>{nav.filter(n=>allowed(n.roles)).map(n=>{const Icon=n.icon;const children=n.children?.filter(c=>allowed(c.roles))??[];const selected=active(n.path)||children.some(c=>active(c.path));const open=expanded[n.path]??selected;return <div key={n.path} className="nav-group"><div className={'nav-line '+(selected?'nav-active':'')}><Link href={n.path} title={n.label}><Icon size={19}/><span>{n.label}</span></Link>{children.length>0&&<button aria-label={(open?'Collapse ':'Expand ')+n.label} onClick={()=>setExpanded(x=>({...x,[n.path]:!open}))}>{open?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</button>}</div>{children.length>0&&open&&!collapsed&&<div className="nav-sub">{children.map(c=><Link key={c.path} href={c.path} className={active(c.path)?'sub-active':''}>{c.label}</Link>)}</div>}</div>})}</div><div className="sidebar-footer"><div className="profile-avatar">{name}</div><div className="profile-text"><b>{actor.name}</b><small>{human(actor.role)}</small></div><button aria-label="Sign out" title="Sign out" onClick={onLogout}><LogOut size={19}/></button></div></aside><div className="main-area"><header className="topbar"><div className="topbar-left"><button className="mobile-menu" aria-label="Open navigation" onClick={()=>setMobile(true)}><Menu size={24}/></button><span>Workspace</span><ChevronRight size={15}/><strong>{activeRoot?.label??'Overview'}</strong></div><div className="topbar-right"><span className="online-dot"/> <span>Connected</span><Link className="top-avatar" href="/settings" title="Account settings">{name}</Link></div></header><main className="page-content">{children}</main>{actor.role==='WORKER'&&<nav className="mobile-bottom">{[{p:'/',l:'Today',I:LayoutDashboard},{p:'/timesheets',l:'Time',I:Clock3},{p:'/tasks',l:'Tasks',I:ClipboardList},{p:'/safety',l:'Safety',I:ShieldCheck}].map(({p,l,I})=><Link href={p} className={active(p)?'active':''} key={p}><I size={22}/><span>{l}</span></Link>)}</nav>}</div></div>;
}
export function Fieldspan(){
 const [actor,setActor]=useState<Actor|null>(null);const [initial,setInitial]=useState(true);const [error,setError]=useState('');
 const path=usePathname();const router=useRouter();
 async function load(){try{setActor(await api<Actor>('/auth/me'));setError('');}catch(e){setActor(null);if(!(e instanceof ApiError&&e.status===401))setError(message(e));}finally{setInitial(false)}}
 useEffect(()=>{void load()},[]);
 async function logout(){try{await post('/auth/logout',{});setActor(null);router.replace('/')}catch(e){setError(message(e))}}
 if(initial)return <div className="splash"><Logo/><Loading/></div>;
 if(!actor)return <>{error&&<div className="global-error"><ErrorBox error={error}/></div>}<Login onLogin={load}/></>;
 const parts=path.split('/').filter(Boolean);const root=parts[0]??'';let page:React.ReactNode;
 const manager=actor.role!=='WORKER';
 if(!root||root==='site')page=<OverviewPage actor={actor} site={root==='site'}/>;
 else if(root==='finance'&&manager)page=<FinancePage/>;
 else if(root==='insights'&&manager)page=<OverviewPage actor={actor} insights/>;
 else if(root==='settings')page=<SettingsPage actor={actor} refresh={load}/>;
 else if(root==='users'&&actor.role==='ADMIN')page=<UsersPage/>;
 else if(root==='audit'&&actor.role==='ADMIN')page=<AuditPage/>;
 else if(root==='approvals'&&manager)page=<RecordList key="approval" resource="timesheets" actor={actor} defaultFilter="SUBMITTED"/>;
 else if(root==='weekly')page=<SummaryPage/>;
 else if(root==='calendar')page=<CalendarPage/>;
 else if(root==='schedule')page=<SchedulePage/>;
 else if(root==='board')page=<RecordList key="board" resource="tasks" actor={actor} defaultBoard/>;
 else if(isResource(root)&&(manager||resources[root].worker||root==='workers'))page=parts[1]?<RecordEditor key={path} resource={root} id={parts[1]==='new'?null:parts[1]} actor={actor}/>:<RecordList key={root} resource={root} actor={actor}/>;
 else page=<Empty title="Page unavailable" description="This page is not available to your account."/>;
 return <Shell actor={actor} onLogout={logout}><ErrorBox error={error}/>{page}</Shell>;
}
