import type {MetadataRoute} from 'next';
import {translate} from '@fieldspan/i18n';

/** Default (en) manifest — robust for install prompts; UI language is per-user. */
export default function manifest():MetadataRoute.Manifest{
  const t=(k:string)=>translate('en',k);
  return {
    id:'/',
    name:t('manifest.name'),
    short_name:'FieldSpan',
    description:t('manifest.description'),
    start_url:'/?source=pwa',
    scope:'/',
    display:'standalone',
    orientation:'any',
    background_color:'#f4f7fa',
    theme_color:'#112b43',
    lang:'en-CA',
    dir:'ltr',
    categories:['business','productivity'],
    icons:[
      {src:'/icons/icon-192.png',sizes:'192x192',type:'image/png'},
      {src:'/icons/icon-512.png',sizes:'512x512',type:'image/png'},
      {src:'/icons/maskable-192.png',sizes:'192x192',type:'image/png',purpose:'maskable'},
      {src:'/icons/maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'},
    ],
    shortcuts:[
      {name:t('manifest.shortcut.time'),url:'/timesheets/new',icons:[{src:'/icons/icon-192.png',sizes:'192x192'}]},
      {name:t('manifest.shortcut.jha'),url:'/safety/new',icons:[{src:'/icons/icon-192.png',sizes:'192x192'}]},
    ],
  };
}
