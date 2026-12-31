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
              bar.innerHTML='<span>New version available</span><button type="button">Update</button>';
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
