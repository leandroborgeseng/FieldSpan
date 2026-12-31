export type TableDensity='compact'|'default'|'comfortable';
export type SortDir='asc'|'desc';
export type SortState={key:string;dir:SortDir}|null;

const DENSITY_KEY='fs-table-density';
const COLUMNS_PREFIX='fs-table-cols:';

export const DENSITY_ROW_PX:Record<TableDensity,number>={compact:36,default:44,comfortable:52};

export function readDensity():TableDensity{
  try{
    const v=localStorage.getItem(DENSITY_KEY);
    if(v==='compact'||v==='default'||v==='comfortable')return v;
  }catch{/* ignore */}
  return 'default';
}
export function writeDensity(d:TableDensity){
  try{localStorage.setItem(DENSITY_KEY,d);}catch{/* ignore */}
}

export function readVisibleColumns(listKey:string,all:string[]):string[]{
  try{
    const raw=localStorage.getItem(COLUMNS_PREFIX+listKey);
    if(!raw)return all;
    const parsed=JSON.parse(raw) as string[];
    if(!Array.isArray(parsed))return all;
    const kept=parsed.filter(c=>all.includes(c));
    // Migrate saved prefs: newly added schema columns appear as visible.
    const missing=all.filter(c=>!kept.includes(c));
    const merged=kept.length?[...kept,...missing]:all;
    if(missing.length&&kept.length){
      try{localStorage.setItem(COLUMNS_PREFIX+listKey,JSON.stringify(merged));}catch{/* ignore */}
    }
    return merged.length?merged:all;
  }catch{return all;}
}
export function writeVisibleColumns(listKey:string,cols:string[]){
  try{localStorage.setItem(COLUMNS_PREFIX+listKey,JSON.stringify(cols));}catch{/* ignore */}
}

export function toggleSort(current:SortState,key:string):SortState{
  if(!current||current.key!==key)return {key,dir:'asc'};
  if(current.dir==='asc')return {key,dir:'desc'};
  return null;
}

export function sortRows<T extends Record<string,unknown>>(rows:T[],sort:SortState,valueOf:(row:T,key:string)=>string|number):T[]{
  if(!sort)return rows;
  const copy=[...rows];
  copy.sort((a,b)=>{
    const av=valueOf(a,sort.key);const bv=valueOf(b,sort.key);
    const an=typeof av==='number'?av:Number(av);const bn=typeof bv==='number'?bv:Number(bv);
    let cmp=0;
    if(Number.isFinite(an)&&Number.isFinite(bn)&&String(av)!==''&&String(bv)!=='')cmp=an-bn;
    else cmp=String(av).localeCompare(String(bv),undefined,{numeric:true,sensitivity:'base'});
    return sort.dir==='asc'?cmp:-cmp;
  });
  return copy;
}

export const NUMERIC_COLUMNS=new Set(['hours','quantity','rate','amountCents','contractValue','unitCost','targetQty','completedQty','area','receivedQty','poNumber','coNumber','priceTotalCents','costTotalCents','scheduleImpactDays']);
