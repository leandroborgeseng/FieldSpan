export type PaletteGroup='Navigate'|'Create'|'Approvals'|'Help';

export type PaletteAction={
  id:string;
  /** i18n key for the visible label */
  labelKey:string;
  group:PaletteGroup;
  /** i18n key for the group heading */
  groupKey:string;
  keywords?:string;
  href?:string;
  run?:()=>void;
  /** English fallback used only by tests / keyword search */
  label:string;
};

const groupKey=(g:PaletteGroup)=>'palette.group.'+g;

export function defaultPaletteActions(role:'ADMIN'|'MANAGER'|'WORKER'):PaletteAction[]{
  const manager=role!=='WORKER';
  const items:PaletteAction[]=[
    {id:'nav-overview',label:'Go to Overview',labelKey:'palette.nav.overview',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'home dashboard',href:'/'},
    {id:'nav-site',label:'Go to Site operations',labelKey:'palette.nav.site',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'chantier',href:'/site'},
    {id:'nav-timesheets',label:'Go to Timesheets',labelKey:'palette.nav.timesheets',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'hours feuilles',href:'/timesheets'},
    {id:'nav-tasks',label:'Go to Tasks',labelKey:'palette.nav.tasks',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'board',href:'/tasks'},
    {id:'nav-projects',label:'Go to Projects',labelKey:'palette.nav.projects',group:'Navigate',groupKey:groupKey('Navigate'),href:'/projects'},
    {id:'nav-safety',label:'Go to Safety & JHA',labelKey:'palette.nav.safety',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'ast',href:'/safety'},
    {id:'nav-daily-logs',label:'Go to Daily logs',labelKey:'palette.nav.dailyLogs',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'journal chantier diary',href:'/daily-logs'},
    {id:'nav-settings',label:'Go to Settings',labelKey:'palette.nav.settings',group:'Navigate',groupKey:groupKey('Navigate'),href:'/settings'},
    {id:'create-timesheet',label:'New timesheet',labelKey:'palette.create.timesheet',group:'Create',groupKey:groupKey('Create'),keywords:'log hours',href:'/timesheets/new'},
    {id:'create-safety',label:'New daily JHA',labelKey:'palette.create.safety',group:'Create',groupKey:groupKey('Create'),keywords:'safety',href:'/safety/new'},
    {id:'create-daily-log',label:'New daily log',labelKey:'palette.create.dailyLog',group:'Create',groupKey:groupKey('Create'),keywords:'site report journal',href:'/daily-logs/new'},
    {id:'help-shortcuts',label:'Keyboard shortcuts',labelKey:'palette.help.shortcuts',group:'Help',groupKey:groupKey('Help'),keywords:'? map',href:'#shortcuts'},
  ];
  if(manager){
    items.splice(3,0,{id:'nav-approvals',label:'Go to Approvals',labelKey:'palette.nav.approvals',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'queue pending',href:'/approvals'});
    items.push(
      {id:'nav-po',label:'Go to Purchase orders',labelKey:'palette.nav.po',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'procurement',href:'/purchase-orders'},
      {id:'nav-change-orders',label:'Go to Change orders',labelKey:'palette.nav.changeOrders',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'co contract variation',href:'/change-orders'},
      {id:'nav-job-costing',label:'Go to Job costing',labelKey:'palette.nav.jobCosting',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'budget actual committed cost code',href:'/job-costing'},
      {id:'nav-cost-codes',label:'Go to Cost codes',labelKey:'palette.nav.costCodes',group:'Navigate',groupKey:groupKey('Navigate'),keywords:'budget codes',href:'/cost-codes'},
      {id:'nav-finance',label:'Go to Financials',labelKey:'palette.nav.finance',group:'Navigate',groupKey:groupKey('Navigate'),href:'/finance'},
      {id:'nav-insights',label:'Go to Insights',labelKey:'palette.nav.insights',group:'Navigate',groupKey:groupKey('Navigate'),href:'/insights'},
      {id:'create-po',label:'New purchase order',labelKey:'palette.create.po',group:'Create',groupKey:groupKey('Create'),href:'/purchase-orders/new'},
      {id:'create-change-order',label:'New change order',labelKey:'palette.create.changeOrder',group:'Create',groupKey:groupKey('Create'),keywords:'co draft',href:'/change-orders/new'},
      {id:'approve-queue',label:'Open approval queue',labelKey:'palette.approvals.open',group:'Approvals',groupKey:groupKey('Approvals'),href:'/approvals'},
    );
  }
  return items;
}

export function filterPaletteActions(actions:PaletteAction[],query:string,localize?:(a:PaletteAction)=>{label:string;group:string}):PaletteAction[]{
  const q=query.trim().toLowerCase();
  if(!q)return actions;
  return actions.filter(a=>{
    const loc=localize?.(a);
    const hay=(loc?.label??a.label)+' '+(a.keywords??'')+' '+(loc?.group??a.group)+' '+a.label+' '+a.group;
    return q.split(/\s+/).every(part=>hay.toLowerCase().includes(part));
  });
}
