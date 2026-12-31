import {api,ApiError} from '../api';
import {enqueueOutbox,listOutbox,updateOutbox,removeOutbox,type OutboxItem,cacheRecords,readCached} from './db';

export type SyncListener=(state:{online:boolean;pending:number;attention:number;syncing:boolean})=>void;
const listeners=new Set<SyncListener>();
let syncing=false;
let timer:ReturnType<typeof setInterval>|null=null;

export function subscribeSync(fn:SyncListener){listeners.add(fn);void emit();return ()=>{listeners.delete(fn);};}
async function emit(){
  const items=typeof indexedDB==='undefined'?[]:await listOutbox().catch(()=>[] as OutboxItem[]);
  const pending=items.filter(i=>i.status==='pending'||i.status==='syncing'||i.status==='failed').length;
  const attention=items.filter(i=>i.status==='conflict').length;
  const online=typeof navigator==='undefined'?true:navigator.onLine;
  for(const fn of listeners)fn({online,pending,attention,syncing});
}

async function blobToBase64(blob:Blob){
  const buf=await blob.arrayBuffer();
  let binary='';const bytes=new Uint8Array(buf);for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export async function flushOutbox(){
  if(syncing||(typeof navigator!=='undefined'&&!navigator.onLine)){await emit();return;}
  syncing=true;await emit();
  try{
    const items=(await listOutbox()).filter(i=>i.status==='pending'||i.status==='failed').sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
    for(const item of items){
      await updateOutbox(item.id,{status:'syncing',attempts:item.attempts+1});
      try{
        if(item.op==='create'){
          const saved=await api('/records/'+item.resource,{
            method:'POST',
            body:JSON.stringify({data:item.payload}),
            headers:{'Idempotency-Key':item.id},
          });
          if(item.attachment&&item.resource==='documents'){
            const base64=await blobToBase64(item.attachment.blob);
            await api('/records/documents/'+saved.id+'/attachment',{method:'POST',body:JSON.stringify({fileName:item.attachment.fileName,mimeType:item.attachment.mimeType,base64,version:saved.version})});
          }else if(item.attachment&&item.resource==='safety'){
            // Create companion document with photo evidence after JHA sync
            const doc=await api('/records/documents',{method:'POST',body:JSON.stringify({data:{projectId:item.payload.projectId,workerId:item.payload.workerId,name:'JHA photo '+item.payload.workDate,kind:'Photo'}}),headers:{'Idempotency-Key':item.id+'-photo'}});
            const base64=await blobToBase64(item.attachment.blob);
            await api('/records/documents/'+doc.id+'/attachment',{method:'POST',body:JSON.stringify({fileName:item.attachment.fileName,mimeType:item.attachment.mimeType,base64,version:doc.version})});
          }else if(item.attachment&&item.resource==='daily-logs'){
            const raw=item.attachment.blob;
            const blob=raw instanceof Blob?raw:new Blob([raw as BlobPart],{type:item.attachment.mimeType||'image/jpeg'});
            const base64=await blobToBase64(blob);
            const caption=String(item.payload.photoCaption??'');
            try{
              await api('/records/daily-logs/'+saved.id+'/photo',{
                method:'POST',
                body:JSON.stringify({fileName:item.attachment.fileName||'photo.jpg',mimeType:item.attachment.mimeType||'image/jpeg',base64,version:saved.version,caption}),
                headers:{'Idempotency-Key':item.id+'-photo'},
              });
            }catch{
              // Fallback mirrors JHA: companion document evidence when direct attach races version.
              const doc=await api('/records/documents',{method:'POST',body:JSON.stringify({data:{projectId:item.payload.projectId,workerId:item.payload.workerId,name:'Daily log photo '+item.payload.workDate+(caption?': '+caption:''),kind:'Photo',notes:caption||null}}),headers:{'Idempotency-Key':item.id+'-photo-doc'}});
              await api('/records/documents/'+doc.id+'/attachment',{method:'POST',body:JSON.stringify({fileName:item.attachment.fileName||'photo.jpg',mimeType:item.attachment.mimeType||'image/jpeg',base64,version:doc.version})});
            }
          }
          await removeOutbox(item.id);
        }else if(item.op==='update'){
          try{
            await api('/records/'+item.resource+'/'+item.serverId,{method:'PATCH',body:JSON.stringify({data:item.payload,version:item.baseVersion}),headers:{'Idempotency-Key':item.id}});
            await removeOutbox(item.id);
          }catch(e){
            if(e instanceof ApiError&&e.status===409){
              const server=await api('/records/'+item.resource+'/'+item.serverId);
              await updateOutbox(item.id,{status:'conflict',conflictServer:server,lastError:'Version conflict'});
            }else throw e;
          }
        }else if(item.op==='transition'){
          await api('/records/'+item.resource+'/'+item.serverId+'/transition',{method:'POST',body:JSON.stringify(item.payload),headers:{'Idempotency-Key':item.id}});
          await removeOutbox(item.id);
        }
      }catch(e){
        const status=e instanceof ApiError?e.status:0;
        if(status>=400&&status<500&&status!==409&&status!==401){
          await updateOutbox(item.id,{status:'failed',lastError:e instanceof Error?e.message:'Failed'});
        }else if(status===409){
          await updateOutbox(item.id,{status:'conflict',lastError:'Conflict'});
        }else{
          await updateOutbox(item.id,{status:'pending',lastError:e instanceof Error?e.message:'Network error'});
          break;
        }
      }
    }
  }finally{
    syncing=false;await emit();
  }
}

export async function queueCreate(resource:'timesheets'|'safety'|'daily-logs',payload:Record<string,unknown>,attachment?:OutboxItem['attachment']){
  const item=await enqueueOutbox({id:crypto.randomUUID(),resource,op:'create',payload,attachment});
  void flushOutbox();
  return item;
}

export async function rememberList(resource:string,data:unknown){
  try{await cacheRecords(resource,data);}catch{/* ignore */}
}
export async function offlineList(resource:string){
  return readCached(resource);
}

export function startSyncWatchers(){
  if(typeof window==='undefined')return ()=>{};
  const onOnline=()=>void flushOutbox();
  const onVis=()=>{if(document.visibilityState==='visible')void flushOutbox();};
  window.addEventListener('online',onOnline);
  window.addEventListener('offline',()=>void emit());
  document.addEventListener('visibilitychange',onVis);
  timer=setInterval(()=>void flushOutbox(),60000);
  if('serviceWorker' in navigator){
    navigator.serviceWorker.ready.then(reg=>{
      // Background Sync when supported (Chrome/Android)
      const anyReg=reg as ServiceWorkerRegistration & {sync?:{register:(tag:string)=>Promise<void>}};
      anyReg.sync?.register('fs-outbox').catch(()=>{});
    }).catch(()=>{});
  }
  void flushOutbox();
  return ()=>{
    window.removeEventListener('online',onOnline);
    window.removeEventListener('offline',()=>void emit());
    document.removeEventListener('visibilitychange',onVis);
    if(timer)clearInterval(timer);
  };
}

export async function resolveConflict(id:string,choice:'keep'|'server'|'duplicate'){
  const items=await listOutbox();
  const item=items.find(i=>i.id===id);
  if(!item)return;
  if(choice==='server'){await removeOutbox(id);await emit();return;}
  if(choice==='keep'){
    await updateOutbox(id,{status:'pending',baseVersion:(item.conflictServer as {version?:number})?.version,op:'update'});
    await flushOutbox();
    return;
  }
  await updateOutbox(id,{status:'pending',op:'create',serverId:undefined,baseVersion:undefined,conflictServer:undefined});
  await flushOutbox();
}
