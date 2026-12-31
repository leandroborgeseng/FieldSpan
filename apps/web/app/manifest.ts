import type {MetadataRoute} from 'next';

export default function manifest():MetadataRoute.Manifest{
  return {
    id:'/',
    name:'FieldSpan — Construction operations',
    short_name:'FieldSpan',
    description:'Connected construction operations for specialty trade contractors.',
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
      {name:'Log time',url:'/timesheets/new',icons:[{src:'/icons/icon-192.png',sizes:'192x192'}]},
      {name:'Daily JHA',url:'/safety/new',icons:[{src:'/icons/icon-192.png',sizes:'192x192'}]},
    ],
  };
}
