export type TableDensity='compact'|'default'|'comfortable';
export type SortDir='asc'|'desc';
export type SortState={key:string;dir:SortDir}|null;

const DENSITY_KEY='fs-table-density';
const COLUMNS_PREFIX='fs-table-cols:';

export type ColumnPrefs={visible:string[];known:string[]};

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

/**
 * Column visibility prefs.
 * - `visible`: columns the user wants shown
 * - `known`: schema columns present when prefs were last saved
 * New columns (in `all` but not in `known`) are added to visible.
 * Columns the user hid stay hidden (in known, not in visible).
 * Legacy string[] prefs migrate once: known = current `all` so hidden columns are not re-shown.
 */
export function migrateColumnPrefs(raw:unknown,all:string[]):ColumnPrefs{
  if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
    const obj=raw as {visible?:unknown;known?:unknown};
    if(Array.isArray(obj.visible)&&Array.isArray(obj.known)){
      const known=obj.known.filter((c):c is string=>typeof c==='string');
      const visible=obj.visible.filter((c):c is string=>typeof c==='string'&&all.includes(c));
      const newCols=all.filter(c=>!known.includes(c));
      const merged=Array.from(new Set([...visible,...newCols]));
      return {visible:merged.length?merged:all,known:Array.from(new Set([...known,...all]))};
    }
  }
  if(Array.isArray(raw)){
    const legacy=raw.filter((c):c is string=>typeof c==='string');
    const visible=legacy.filter(c=>all.includes(c));
    // Snapshot current schema as known so previously hidden columns stay hidden.
    return {visible:visible.length?visible:all,known:[...all]};
  }
  return {visible:all,known:[...all]};
}

export function readVisibleColumns(listKey:string,all:string[]):string[]{
  try{
    const raw=localStorage.getItem(COLUMNS_PREFIX+listKey);
    if(!raw)return all;
    const parsed=JSON.parse(raw);
    const prefs=migrateColumnPrefs(parsed,all);
    const prevKnown=Array.isArray(parsed?.known)?parsed.known as string[]:Array.isArray(parsed)?all:all;
    const changed=prefs.known.length!==prevKnown.length||prefs.known.some(c=>!prevKnown.includes(c))||Array.isArray(parsed);
    if(changed){
      try{localStorage.setItem(COLUMNS_PREFIX+listKey,JSON.stringify({visible:prefs.visible,known:prefs.known}));}catch{/* ignore */}
    }
    return prefs.visible.length?prefs.visible:all;
  }catch{return all;}
}
export function writeVisibleColumns(listKey:string,cols:string[],all?:string[]){
  try{
    const known=all??cols;
    localStorage.setItem(COLUMNS_PREFIX+listKey,JSON.stringify({visible:cols,known:Array.from(new Set([...known,...cols]))}));
  }catch{/* ignore */}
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

export const NUMERIC_COLUMNS=new Set(['hours','quantity','rate','amountCents','contractValue','unitCost','targetQty','completedQty','area','receivedQty','poNumber','coNumber','priceTotalCents','costTotalCents','scheduleImpactDays','budgetedCents','budgetedAmount','revisedCents','committedCents','actualCents','remainingCents','consumedPct']);
