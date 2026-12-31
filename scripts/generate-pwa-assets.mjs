/** Generate FieldSpan PWA icons, favicon and iOS splash screens. */
import sharp from 'sharp';
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const root=join(process.cwd(),'apps/web/public');
const icons=join(root,'icons');
const splashes=join(root,'splashes');
mkdirSync(icons,{recursive:true});
mkdirSync(splashes,{recursive:true});

const navy='#112b43';
const blue='#2474ed';
const canvas='#f4f7fa';

function logoSvg(size,pad=0.18){
  const s=size; const m=s*pad; const w=s-m*2; const g=w*0.08; const bar=w*0.22;
  const x0=m; const base=s-m; const h1=w*0.45; const h2=w*0.72; const h3=w;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" fill="${navy}"/>
  <rect x="${x0}" y="${base-h1}" width="${bar}" height="${h1}" rx="${bar*0.2}" fill="${blue}"/>
  <rect x="${x0+bar+g}" y="${base-h2}" width="${bar}" height="${h2}" rx="${bar*0.2}" fill="${blue}"/>
  <rect x="${x0+2*(bar+g)}" y="${base-h3}" width="${bar}" height="${h3}" rx="${bar*0.2}" fill="${blue}"/>
</svg>`;
}

async function png(svg,file,size){
  await sharp(Buffer.from(svg)).resize(size,size).png().toFile(file);
}

await png(logoSvg(512,0.18),join(icons,'icon-512.png'),512);
await png(logoSvg(192,0.18),join(icons,'icon-192.png'),192);
await png(logoSvg(512,0.28),join(icons,'maskable-512.png'),512);
await png(logoSvg(192,0.28),join(icons,'maskable-192.png'),192);
await png(logoSvg(180,0.18),join(root,'apple-touch-icon.png'),180);
await png(logoSvg(32,0.18),join(root,'favicon-32.png'),32);
await sharp(Buffer.from(logoSvg(32,0.18))).resize(32,32).png().toFile(join(root,'favicon.ico'));

const splashSizes=[
  [750,1334],[828,1792],[1125,2436],[1170,2532],[1179,2556],[1242,2688],[1284,2778],[1290,2796],[1320,2868],
  [1536,2048],[1620,2160],[1668,2388],[2048,2732],
];
for(const [w,h] of splashSizes){
  const logo=Math.round(Math.min(w,h)*0.22);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <rect width="100%" height="100%" fill="${canvas}"/>
    <g transform="translate(${(w-logo)/2},${(h-logo)/2})">${logoSvg(logo,0.18).replace(/<\/?svg[^>]*>/g,'').replace(/width="[^"]*" height="[^"]*" viewBox="[^"]*"/,'')}</g>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(join(splashes,`apple-splash-${w}-${h}.png`));
}
writeFileSync(join(root,'.gitkeep'),'');
console.log('PWA assets generated');
