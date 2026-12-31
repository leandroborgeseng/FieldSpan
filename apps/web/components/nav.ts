import type {LucideIcon} from 'lucide-react';
import {LayoutDashboard,Building2,Users,Clock3,ClipboardList,Boxes,ShoppingCart,ShieldCheck,TrendingUp,FolderOpen,Wallet,Settings,BarChart3,HardHat,CheckSquare,NotebookPen,FileDiff,Calculator} from 'lucide-react';
import type {Actor} from './api';

export type BottomItem={key:string;labelKey:string;path:string;icon:LucideIcon};
export type MoreItem={labelKey:string;path:string;icon:LucideIcon;group:'field'|'office'|'account';roles?:Actor['role'][]};

export function bottomNavFor(role:Actor['role']):BottomItem[]{
  if(role==='WORKER')return [
    {key:'today',labelKey:'nav.today',path:'/',icon:LayoutDashboard},
    {key:'time',labelKey:'nav.time',path:'/timesheets',icon:Clock3},
    {key:'tasks',labelKey:'nav.tasks',path:'/tasks',icon:ClipboardList},
    {key:'safety',labelKey:'nav.safety',path:'/safety',icon:ShieldCheck},
    {key:'more',labelKey:'nav.more',path:'/more',icon:HardHat},
  ];
  return [
    {key:'overview',labelKey:'nav.overview',path:'/',icon:LayoutDashboard},
    {key:'site',labelKey:'nav.site',path:'/site',icon:HardHat},
    {key:'approvals',labelKey:'nav.approvals',path:'/approvals',icon:CheckSquare},
    {key:'projects',labelKey:'nav.projects',path:'/projects',icon:Building2},
    {key:'more',labelKey:'nav.more',path:'/more',icon:Settings},
  ];
}

export function moreItemsFor(role:Actor['role']):MoreItem[]{
  const all:MoreItem[]=[
    {labelKey:'nav.site',path:'/site',icon:HardHat,group:'field',roles:['WORKER']},
    {labelKey:'nav.projects',path:'/projects',icon:Building2,group:'field',roles:['WORKER']},
    {labelKey:'nav.timesheets',path:'/timesheets',icon:Clock3,group:'field',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.weekly',path:'/weekly',icon:Clock3,group:'field',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.tasks',path:'/tasks',icon:ClipboardList,group:'field',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.board',path:'/board',icon:ClipboardList,group:'field'},
    {labelKey:'nav.calendar',path:'/calendar',icon:ClipboardList,group:'field'},
    {labelKey:'nav.workOrders',path:'/work-orders',icon:ClipboardList,group:'field'},
    {labelKey:'nav.safety',path:'/safety',icon:ShieldCheck,group:'field',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.dailyLogs',path:'/daily-logs',icon:NotebookPen,group:'field'},
    {labelKey:'nav.changeOrders',path:'/change-orders',icon:FileDiff,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.costCodes',path:'/cost-codes',icon:Calculator,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.jobCosting',path:'/job-costing',icon:Wallet,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.incidents',path:'/incidents',icon:ShieldCheck,group:'field',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.materialUsage',path:'/material-usage',icon:Boxes,group:'field',roles:['WORKER']},
    {labelKey:'nav.materials',path:'/materials',icon:Boxes,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.procurement',path:'/purchase-orders',icon:ShoppingCart,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.suppliers',path:'/suppliers',icon:ShoppingCart,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.workforce',path:'/workers',icon:Users,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.progress',path:'/progress',icon:TrendingUp,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.financials',path:'/finance',icon:Wallet,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.documents',path:'/documents',icon:FolderOpen,group:'field'},
    {labelKey:'nav.insights',path:'/insights',icon:BarChart3,group:'office',roles:['ADMIN','MANAGER']},
    {labelKey:'nav.settings',path:'/settings',icon:Settings,group:'account'},
    {labelKey:'nav.users',path:'/users',icon:Users,group:'account',roles:['ADMIN']},
    {labelKey:'nav.audit',path:'/audit',icon:FolderOpen,group:'account',roles:['ADMIN']},
  ];
  return all.filter(i=>!i.roles||i.roles.includes(role));
}

export function pageTitleKey(path:string):string{
  if(path==='/'||path==='')return 'nav.overview';
  const map:Record<string,string>={
    site:'nav.site',projects:'nav.projects',workers:'nav.workforce',timesheets:'nav.timesheets',
    tasks:'nav.tasks',materials:'nav.materials','purchase-orders':'nav.procurement',safety:'nav.safety',
    progress:'nav.progress',finance:'nav.financials',documents:'nav.documents',insights:'nav.insights',
    settings:'nav.settings',users:'nav.users',audit:'nav.audit',approvals:'nav.approvals',weekly:'nav.weekly',
    calendar:'nav.calendar',board:'nav.board','work-orders':'nav.workOrders',schedule:'nav.schedule',
    locations:'nav.locations',clients:'nav.clients',crews:'nav.crews',assignments:'nav.assignments',
    qualifications:'nav.qualifications',rates:'nav.rates','material-usage':'nav.materialUsage',
    suppliers:'nav.suppliers',incidents:'nav.incidents','daily-logs':'nav.dailyLogs','change-orders':'nav.changeOrders',
    'cost-codes':'nav.costCodes','job-costing':'nav.jobCosting',more:'nav.more',
  };
  const root=path.split('/').filter(Boolean)[0]??'';
  return map[root]??'nav.overview';
}
