'use client';
import {useEffect} from 'react';

export function SerwistProvider({children}:{children:React.ReactNode}){
  useEffect(()=>{
    if(typeof window==='undefined'||!('serviceWorker' in navigator))return;
    const register=async()=>{
      try{
        const reg=await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});
        reg.addEventListener('updatefound',()=>{
          const worker=reg.installing;
          if(!worker)return;
          worker.addEventListener('statechange',()=>{
            if(worker.state==='installed'&&navigator.serviceWorker?.controller){
              const bar=document.createElement('div');
              bar.className='sw-update-banner';
              const locale=(()=>{try{return localStorage.getItem('fs-locale')||'en';}catch{return 'en';}})();
              const msg=(window as any).__FS_I18N__?.sw?.updateAvailable
                || (locale.startsWith('pt')?'Nova versão disponível':locale.startsWith('es')?'Nueva versión disponible':'New version available');
              const btn=(window as any).__FS_I18N__?.sw?.update
                || (locale.startsWith('pt')?'Atualizar':locale.startsWith('es')?'Actualizar':'Update');
              bar.innerHTML='<span>'+msg+'</span><button type="button">'+btn+'</button>';
              bar.querySelector('button')?.addEventListener('click',()=>{
                worker.postMessage({type:'SKIP_WAITING'});
                window.location.reload();
              });
              document.body.appendChild(bar);
            }
          });
        });
      }catch{
        // SW may be unavailable in local HTTP edge cases
      }
    };
    void register();
  },[]);
  return <>{children}</>;
}
