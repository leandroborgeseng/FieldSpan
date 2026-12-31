import './globals.css';
import type {Metadata,Viewport} from 'next';
import {SerwistProvider} from './serwist-provider';

const splash=[
  [750,1334,2],[828,1792,2],[1125,2436,3],[1170,2532,3],[1179,2556,3],[1242,2688,3],[1284,2778,3],[1290,2796,3],[1320,2868,3],
  [1536,2048,2],[1620,2160,2],[1668,2388,2],[2048,2732,2],
] as const;

export const metadata:Metadata={
  // document.title (brand + slogan) is set client-side per locale in I18nProvider / offline page.
  description:'Connected construction operations for specialty trade contractors.',
  applicationName:'FieldSpan',
  appleWebApp:{capable:true,title:'FieldSpan',statusBarStyle:'default'},
  icons:{
    icon:[{url:'/favicon-32.png',sizes:'32x32',type:'image/png'},{url:'/favicon.ico'}],
    apple:{url:'/apple-touch-icon.png',sizes:'180x180'},
  },
  other:{
    'mobile-web-app-capable':'yes',
  },
};

export const viewport:Viewport={
  width:'device-width',
  initialScale:1,
  viewportFit:'cover',
  themeColor:'#112b43',
};

export default function Layout({children}:{children:React.ReactNode}){
  return (
    <html lang="en-CA">
      <head>
        {splash.map(([w,h,d])=>(
          <link
            key={`${w}-${h}`}
            rel="apple-touch-startup-image"
            href={`/splashes/apple-splash-${w}-${h}.png`}
            media={`(device-width: ${Math.round(w/d)}px) and (device-height: ${Math.round(h/d)}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)`}
          />
        ))}
      </head>
      <body>
        <SerwistProvider>{children}</SerwistProvider>
      </body>
    </html>
  );
}
