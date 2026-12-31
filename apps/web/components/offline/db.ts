import {openDB,type DBSchema,type IDBPDatabase} from 'idb';

export type OutboxStatus='pending'|'syncing'|'failed'|'conflict'|'synced';
export type OutboxOp='create'|'update'|'transition'|'attachment';
export type OutboxItem={
  id:string;
  resource:'timesheets'|'safety'|'documents'|'daily-logs';
  op:OutboxOp;
  payload:Record<string,unknown>;
  baseVersion?:number;
  createdAt:string;
  attempts:number;
  lastError?:string;
  status:OutboxStatus;
  attachment?:{fileName:string;mimeType:string;blob:Blob};
  serverId?:string;
  conflictServer?:Record<string,unknown>;
};

type FsDB=DBSchema&{
  drafts:{key:string;value:{id:string;resource:string;payload:Record<string,unknown>;updatedAt:string}};
  outbox:{key:string;value:OutboxItem};
  cache_records:{key:string;value:{key:string;resource:string;data:unknown;updatedAt:string}};
  meta:{key:string;value:{key:string;value:unknown}};
};

const DB_NAME='fieldspan-offline';
const DB_VERSION=1;
let dbPromise:Promise<IDBPDatabase<FsDB>>|null=null;

export function getOfflineDb(){
  if(typeof indexedDB==='undefined')throw new Error('IndexedDB unavailable');
  if(!dbPromise)dbPromise=openDB<FsDB>(DB_NAME,DB_VERSION,{
    upgrade(db){
      if(!db.objectStoreNames.contains('drafts'))db.createObjectStore('drafts',{keyPath:'id'});
      if(!db.objectStoreNames.contains('outbox'))db.createObjectStore('outbox',{keyPath:'id'});
      if(!db.objectStoreNames.contains('cache_records'))db.createObjectStore('cache_records',{keyPath:'key'});
      if(!db.objectStoreNames.contains('meta'))db.createObjectStore('meta',{keyPath:'key'});
    },
  });
  return dbPromise;
}

export async function enqueueOutbox(item:Omit<OutboxItem,'attempts'|'status'|'createdAt'>&Partial<Pick<OutboxItem,'attempts'|'status'|'createdAt'>>){
  const db=await getOfflineDb();
  const full:OutboxItem={
    attempts:0,
    status:'pending',
    createdAt:new Date().toISOString(),
    ...item,
  };
  await db.put('outbox',full);
  return full;
}

export async function listOutbox(){
  const db=await getOfflineDb();
  return db.getAll('outbox');
}

export async function updateOutbox(id:string,patch:Partial<OutboxItem>){
  const db=await getOfflineDb();
  const row=await db.get('outbox',id);
  if(!row)return null;
  const next={...row,...patch};
  await db.put('outbox',next);
  return next;
}

export async function removeOutbox(id:string){
  const db=await getOfflineDb();
  await db.delete('outbox',id);
}

export async function saveDraft(id:string,resource:string,payload:Record<string,unknown>){
  const db=await getOfflineDb();
  await db.put('drafts',{id,resource,payload,updatedAt:new Date().toISOString()});
}

export async function getDraft(id:string){
  const db=await getOfflineDb();
  return db.get('drafts',id);
}

export async function cacheRecords(resource:string,data:unknown){
  const db=await getOfflineDb();
  await db.put('cache_records',{key:resource,resource,data,updatedAt:new Date().toISOString()});
}

export async function readCached(resource:string){
  const db=await getOfflineDb();
  return db.get('cache_records',resource);
}

export async function clearUserOfflineData(){
  if(typeof indexedDB==='undefined')return;
  try{
    if(dbPromise){
      const db=await dbPromise;
      db.close();
    }
  }catch{/* ignore */}
  dbPromise=null;
  await new Promise<void>((resolve)=>{
    const req=indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess=()=>resolve();
    req.onerror=()=>resolve();
    req.onblocked=()=>resolve();
  });
  if(typeof caches!=='undefined'){
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k.includes('fieldspan')||k.includes('serwist')||k.includes('workbox')||k.includes('pages')||k.includes('apis')).map(k=>caches.delete(k)));
  }
}

export function newClientId(){
  if(typeof crypto!=='undefined'&&crypto.randomUUID)return crypto.randomUUID();
  return 'fs-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
}
