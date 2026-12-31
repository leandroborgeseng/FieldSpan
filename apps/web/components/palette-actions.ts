export type PaletteAction={
  id:string;
  label:string;
  group:'Navigate'|'Create'|'Approvals'|'Help';
  keywords?:string;
  href?:string;
  run?:()=>void;
};

export function defaultPaletteActions(role:'ADMIN'|'MANAGER'|'WORKER'):PaletteAction[]{
  const manager=role!=='WORKER';
  const items:PaletteAction[]=[
    {id:'nav-overview',label:'Go to Overview',group:'Navigate',keywords:'home dashboard',href:'/'},
    {id:'nav-site',label:'Go to Site operations',group:'Navigate',keywords:'chantier',href:'/site'},
    {id:'nav-timesheets',label:'Go to Timesheets',group:'Navigate',keywords:'hours feuilles',href:'/timesheets'},
    {id:'nav-tasks',label:'Go to Tasks',group:'Navigate',keywords:'board',href:'/tasks'},
    {id:'nav-projects',label:'Go to Projects',group:'Navigate',href:'/projects'},
    {id:'nav-safety',label:'Go to Safety & JHA',group:'Navigate',keywords:'ast',href:'/safety'},
    {id:'nav-daily-logs',label:'Go to Daily logs',group:'Navigate',keywords:'journal chantier diary',href:'/daily-logs'},
    {id:'nav-settings',label:'Go to Settings',group:'Navigate',href:'/settings'},
    {id:'create-timesheet',label:'New timesheet',group:'Create',keywords:'log hours',href:'/timesheets/new'},
    {id:'create-safety',label:'New daily JHA',group:'Create',keywords:'safety',href:'/safety/new'},
    {id:'create-daily-log',label:'New daily log',group:'Create',keywords:'site report journal',href:'/daily-logs/new'},
    {id:'help-shortcuts',label:'Keyboard shortcuts',group:'Help',keywords:'? map',href:'#shortcuts'},
  ];
  if(manager){
    items.splice(3,0,{id:'nav-approvals',label:'Go to Approvals',group:'Navigate',keywords:'queue pending',href:'/approvals'});
    items.push(
      {id:'nav-po',label:'Go to Purchase orders',group:'Navigate',keywords:'procurement',href:'/purchase-orders'},
      {id:'nav-change-orders',label:'Go to Change orders',group:'Navigate',keywords:'co contract variation',href:'/change-orders'},
      {id:'nav-job-costing',label:'Go to Job costing',group:'Navigate',keywords:'budget actual committed cost code',href:'/job-costing'},
      {id:'nav-cost-codes',label:'Go to Cost codes',group:'Navigate',keywords:'budget codes',href:'/cost-codes'},
      {id:'nav-finance',label:'Go to Financials',group:'Navigate',href:'/finance'},
      {id:'nav-insights',label:'Go to Insights',group:'Navigate',href:'/insights'},
      {id:'create-po',label:'New purchase order',group:'Create',href:'/purchase-orders/new'},
      {id:'create-change-order',label:'New change order',group:'Create',keywords:'co draft',href:'/change-orders/new'},
      {id:'approve-queue',label:'Open approval queue',group:'Approvals',href:'/approvals'},
    );
  }
  return items;
}

export function filterPaletteActions(actions:PaletteAction[],query:string):PaletteAction[]{
  const q=query.trim().toLowerCase();
  if(!q)return actions;
  return actions.filter(a=>{
    const hay=(a.label+' '+(a.keywords??'')+' '+a.group).toLowerCase();
    return q.split(/\s+/).every(part=>hay.includes(part));
  });
}
