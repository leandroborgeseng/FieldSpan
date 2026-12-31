/// <reference lib="webworker" />
import {defaultCache} from '@serwist/next/worker';
import type {PrecacheEntry,SerwistGlobalConfig} from 'serwist';
import {Serwist,NetworkFirst,NetworkOnly,CacheFirst,ExpirationPlugin} from 'serwist';

declare global{
  interface WorkerGlobalScope extends SerwistGlobalConfig{
    __SW_MANIFEST:(PrecacheEntry|string)[]|undefined;
  }
}
declare const self:ServiceWorkerGlobalScope;

const serwist=new Serwist({
  precacheEntries:self.__SW_MANIFEST,
  skipWaiting:true,
  clientsClaim:true,
  navigationPreload:true,
  runtimeCaching:[
    {
      // Keep login/refresh/logout network-only; /api/auth/me uses NetworkFirst below for offline session.
      matcher:({url,request})=>request.method==='GET'&&url.pathname.startsWith('/api/auth')&&url.pathname!=='/api/auth/me',
      handler:new NetworkOnly(),
    },
    {
      matcher:({request})=>request.method!=='GET',
      handler:new NetworkOnly(),
    },
    {
      matcher:({url,request})=>request.method==='GET'&&(url.pathname.startsWith('/api/records')||url.pathname.startsWith('/api/workspace')||url.pathname==='/api/auth/me'),
      handler:new NetworkFirst({
        cacheName:'fieldspan-api',
        networkTimeoutSeconds:3,
        plugins:[
          {
            // Never persist 401/5xx — a cached 401 after login would clear the offline session.
            cacheWillUpdate:async({response})=>response&&response.ok?response:null,
          },
          new ExpirationPlugin({maxEntries:80,maxAgeSeconds:60*60*12}),
        ],
      }),
    },
    {
      matcher:({request})=>request.mode==='navigate',
      handler:new NetworkFirst({
        cacheName:'fieldspan-pages',
        networkTimeoutSeconds:3,
        plugins:[new ExpirationPlugin({maxEntries:40,maxAgeSeconds:60*60*24})],
      }),
    },
    {
      matcher:({url})=>url.pathname.startsWith('/_next/static/'),
      handler:new CacheFirst({
        cacheName:'fieldspan-static',
        plugins:[new ExpirationPlugin({maxEntries:120,maxAgeSeconds:60*60*24*30})],
      }),
    },
    {
      matcher:({request,url})=>request.destination==='image'||url.pathname.startsWith('/icons/')||url.pathname.startsWith('/splashes/'),
      handler:new CacheFirst({
        cacheName:'fieldspan-images',
        plugins:[new ExpirationPlugin({maxEntries:60,maxAgeSeconds:60*60*24*30})],
      }),
    },
    ...defaultCache,
  ],
  fallbacks:{
    entries:[
      {
        url:'/offline',
        matcher({request}){return request.destination==='document';},
      },
    ],
  },
});

serwist.addEventListeners();

self.addEventListener('sync',(event)=>{
  const e=event as ExtendableEvent&{tag:string};
  if(e.tag==='fs-outbox'){
    e.waitUntil(self.clients.matchAll().then(clients=>{
      for(const c of clients)c.postMessage({type:'FS_SYNC'});
    }));
  }
});

self.addEventListener('message',(event)=>{
  if(event.data?.type==='SKIP_WAITING')self.skipWaiting();
});
