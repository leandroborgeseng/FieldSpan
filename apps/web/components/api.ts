export class ApiError extends Error{constructor(message:string,public status:number){super(message);}}
let refreshing:Promise<boolean>|null=null;
async function refresh(){if(!refreshing)refreshing=fetch('/api/auth/refresh',{method:'POST',credentials:'same-origin'}).then(r=>r.ok).catch(()=>false).finally(()=>{refreshing=null;});return refreshing;}
export async function api<T=any>(path:string,init:RequestInit={},retry=true):Promise<T>{
 const headers=new Headers(init.headers||{});
 if(!headers.has('Content-Type'))headers.set('Content-Type','application/json');
 const method=(init.method||'GET').toUpperCase();
 // Allow the service worker to NetworkFirst-cache GET /auth/me and lists for offline shell.
 const cacheMode=init.cache??(method==='GET'?'default':'no-store');
 const response=await fetch('/api'+path,{...init,credentials:'same-origin',headers,cache:cacheMode});
 if(response.status===401&&retry&&!path.startsWith('/auth/login')&&await refresh())return api<T>(path,init,false);
 if(!response.ok){const body=await response.json().catch(()=>({}));throw new ApiError(Array.isArray(body.message)?body.message.join('; '):body.message||'Request failed. Check your connection.',response.status);}
 return response.json() as Promise<T>;
}
export const post=(path:string,data:unknown)=>api(path,{method:'POST',body:JSON.stringify(data)});
export const patch=(path:string,data:unknown)=>api(path,{method:'PATCH',body:JSON.stringify(data)});
export const del=(path:string)=>api(path,{method:'DELETE'});
export const message=(e:unknown)=>e instanceof Error?e.message:'Something went wrong.';
export const today=()=>new Date().toISOString().slice(0,10);
export type Actor={id:string;orgId:string;name:string;email:string;role:'ADMIN'|'MANAGER'|'WORKER';workerId:string|null;organisation:{name:string;province:string;timezone:string;currency:string;language:string}};
export type Row=Record<string,any>&{id:string;version:number};
export type Options=Record<string,{id:string;label:string}[]>;
