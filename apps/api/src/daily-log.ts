/** Pure helpers for daily logs: labour pull, weather, PDF, close/reopen rules. */

import PDFDocument from 'pdfkit';
import {existsSync,mkdtempSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {inflateSync} from 'node:zlib';

export type LabourEntry={
  timesheetId:string;
  workerId:string;
  workerName:string;
  trade:string;
  hours:number;
  quantity:number;
  payMode:string;
  status:string;
};

export type WeatherResult={
  source:'OPEN_METEO'|'MANUAL'|'NONE';
  summary:string|null;
  tempC:number|null;
  notes:string|null;
  ok:boolean;
  error?:string;
};

export type DailyLogPdfInput={
  id:string;
  workDate:string;
  projectName:string;
  projectCode:string;
  locationName?:string|null;
  status:string;
  weatherSource:string;
  weatherSummary?:string|null;
  weatherTempC?:number|null;
  weatherNotes?:string|null;
  labour:LabourEntry[];
  labourNotes?:string|null;
  activities?:string|null;
  equipmentReceived?:string|null;
  materialsReceived?:string|null;
  occurrences?:string|null;
  occurrenceCategory?:string|null;
  occurrenceImpact?:string|null;
  visitors?:string|null;
  photos?:{caption?:string|null;fileName?:string|null}[];
  supervisorSignature?:string|null;
  closedAt?:string|null;
  authorName?:string|null;
  labels?:{
    title:string;date:string;status:string;author:string;weather:string;labour:string;labourNone:string;
    labourNotes:string;activities:string;equipment:string;materials:string;occurrences:string;impact:string;
    visitors:string;photos:string;photosNone:string;signature:string;closedAt:string;none:string;
  };
};

export function labourFromTimesheets(rows:{id:string;workerId:string;hours:unknown;quantity:unknown;payMode:string;status:string;worker?:{name:string;trade:string}|null}[]):LabourEntry[]{
  return rows
    .filter(r=>r.status==='SUBMITTED'||r.status==='APPROVED')
    .map(r=>({
      timesheetId:r.id,
      workerId:r.workerId,
      workerName:r.worker?.name??r.workerId,
      trade:r.worker?.trade??'',
      hours:Number(r.hours??0),
      quantity:Number(r.quantity??0),
      payMode:r.payMode,
      status:r.status,
    }));
}

export function summarizeLabour(entries:LabourEntry[]){
  const workers=new Set(entries.map(e=>e.workerId));
  const hours=entries.reduce((n,e)=>n+e.hours,0);
  return {workerCount:workers.size,totalHours:Math.round(hours*100)/100,entries:entries.length};
}

/** Open-Meteo WMO weather code → short English label (no paid key). */
export function weatherCodeLabel(code:number):string{
  const map:Record<number,string>={
    0:'Clear',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',
    45:'Fog',48:'Depositing rime fog',
    51:'Light drizzle',53:'Moderate drizzle',55:'Dense drizzle',
    61:'Slight rain',63:'Moderate rain',65:'Heavy rain',
    71:'Slight snow',73:'Moderate snow',75:'Heavy snow',
    80:'Slight rain showers',81:'Moderate rain showers',82:'Violent rain showers',
    95:'Thunderstorm',96:'Thunderstorm with hail',99:'Thunderstorm with heavy hail',
  };
  return map[code]??('Code '+code);
}

export async function fetchOpenMeteoWeather(city:string,province?:string,fetchImpl:typeof fetch=fetch):Promise<WeatherResult>{
  const query=[city,province,'Canada'].filter(Boolean).join(', ');
  try{
    const geoUrl='https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(city)+'&count=1&language=en&format=json';
    const geoRes=await fetchImpl(geoUrl,{signal:AbortSignal.timeout(8000)});
    if(!geoRes.ok)return {source:'OPEN_METEO',summary:null,tempC:null,notes:null,ok:false,error:'Geocoding unavailable'};
    const geo=await geoRes.json() as {results?:{latitude:number;longitude:number;name:string}[]};
    const place=geo.results?.[0];
    if(!place)return {source:'OPEN_METEO',summary:null,tempC:null,notes:null,ok:false,error:'Location not found for '+query};
    const wxUrl=`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`;
    const wxRes=await fetchImpl(wxUrl,{signal:AbortSignal.timeout(8000)});
    if(!wxRes.ok)return {source:'OPEN_METEO',summary:null,tempC:null,notes:null,ok:false,error:'Weather unavailable'};
    const wx=await wxRes.json() as {current?:{temperature_2m?:number;weather_code?:number}};
    const temp=wx.current?.temperature_2m??null;
    const code=wx.current?.weather_code;
    const summary=typeof code==='number'?weatherCodeLabel(code):null;
    return {source:'OPEN_METEO',summary,tempC:temp,notes:'Open-Meteo · '+place.name,ok:true};
  }catch(e){
    return {source:'OPEN_METEO',summary:null,tempC:null,notes:null,ok:false,error:e instanceof Error?e.message:'Weather fetch failed'};
  }
}

export function assertMutableStatus(status:string){
  if(status==='CLOSED')return 'This daily log is closed. Reopen it before editing.';
  if(status==='SUBMITTED'||status==='APPROVED')return 'Submitted or approved daily logs are locked until returned or reopened.';
  return null;
}

export function requireCloseSignature(toStatus:string,signature:string|null|undefined){
  if(toStatus==='CLOSED'&&!(typeof signature==='string'&&signature.trim())){
    return 'Supervisor signature is required to close the daily log.';
  }
  return null;
}

export function requireReopenNote(fromStatus:string,toStatus:string,note:string|undefined){
  if(fromStatus==='CLOSED'&&toStatus==='DRAFT'&&!(typeof note==='string'&&note.trim())){
    return 'Provide a reason for reopening this closed daily log.';
  }
  return null;
}

/** Bundled DejaVu Sans (Bitstream Vera / Arev free license) — never fetched at runtime. */
export function dailyLogFontPath(){
  const candidates=[
    join(__dirname,'..','..','assets','fonts','DejaVuSans.ttf'),
    join(process.cwd(),'assets','fonts','DejaVuSans.ttf'),
    join(process.cwd(),'apps','api','assets','fonts','DejaVuSans.ttf'),
  ];
  for(const p of candidates)if(existsSync(p))return p;
  throw new Error('Bundled DejaVuSans.ttf not found under apps/api/assets/fonts');
}

/** Single-page PDF with embedded Unicode font (no paid service, offline-safe). */
export function buildDailyLogPdf(input:DailyLogPdfInput):Promise<Buffer>{
  return new Promise((resolve,reject)=>{
    try{
      const font=dailyLogFontPath();
      const doc=new PDFDocument({size:'LETTER',margin:48,autoFirstPage:true});
      const chunks:Buffer[]=[];
      doc.on('data',(c:Buffer)=>chunks.push(c));
      doc.on('error',reject);
      doc.on('end',()=>resolve(Buffer.concat(chunks)));
      const L=input.labels??{
        title:'FieldSpan — Daily log',date:'Date',status:'Status',author:'Author',weather:'Weather',
        labour:'Labour on site',labourNone:'  (none from submitted/approved timesheets)',labourNotes:'Labour notes',
        activities:'Activities',equipment:'Equipment received',materials:'Materials received',
        occurrences:'Occurrences / delays',impact:'impact',visitors:'Visitors / inspections',
        photos:'Photos',photosNone:'  (none)',signature:'Supervisor signature',closedAt:'Closed at',none:'None',
      };
      const labelOrNone=(raw:string|null|undefined)=>{
        if(raw==null||raw==='')return null;
        if(raw==='NONE')return L.none;
        return raw;
      };
      doc.registerFont('Body',font);
      doc.font('Body').fontSize(14).text(L.title);
      doc.moveDown(0.4);
      doc.fontSize(11);
      const line=(s:string)=>doc.text(s,{width:516});
      line(input.projectName+' ('+input.projectCode+')');
      line(L.date+': '+input.workDate+(input.locationName?' · '+input.locationName:''));
      line(L.status+': '+input.status+(input.authorName?' · '+L.author+': '+input.authorName:''));
      doc.moveDown(0.3);
      line(L.weather+' ('+input.weatherSource+'): '+(input.weatherSummary||'—')+(input.weatherTempC!=null?' · '+input.weatherTempC+' °C':''));
      if(input.weatherNotes)line(input.weatherNotes);
      doc.moveDown(0.3);
      line(L.labour);
      if(!input.labour.length)line(L.labourNone);
      for(const e of input.labour){
        line('  - '+e.workerName+' · '+e.trade+' · '+(e.payMode==='HOURLY'?e.hours+' h':e.quantity+' units')+' · '+e.status);
      }
      if(input.labourNotes)line(L.labourNotes+': '+input.labourNotes);
      doc.moveDown(0.3);
      line(L.activities+': '+(input.activities||'—'));
      line(L.equipment+': '+(input.equipmentReceived||'—'));
      line(L.materials+': '+(input.materialsReceived||'—'));
      {
        const cat=labelOrNone(input.occurrenceCategory);
        const impact=labelOrNone(input.occurrenceImpact);
        // Omit empty/NONE-only noise; show translated "None"/"Nenhum"/"Ninguno" when category is NONE and there is no free text.
        const occText=input.occurrences||(cat||impact?null:'—');
        const catPart=cat?` [${cat}]`:'';
        const impactPart=impact?` ${L.impact} ${impact}`:'';
        line(L.occurrences+': '+(occText??'')+catPart+impactPart);
      }
      line(L.visitors+': '+(input.visitors||'—'));
      doc.moveDown(0.3);
      line(L.photos);
      if(!input.photos?.length)line(L.photosNone);
      else for(const p of input.photos)line('  - '+(p.fileName||'photo')+(p.caption?': '+p.caption:''));
      doc.moveDown(0.3);
      line(L.signature+': '+(input.supervisorSignature||'—'));
      if(input.closedAt)line(L.closedAt+': '+input.closedAt);
      doc.end();
    }catch(e){reject(e);}
  });
}

/** Decode a PDF hex string (`AABB...`) to bytes. */
function hexToBytes(hex:string):number[]{
  const out:number[]=[];
  for(let i=0;i+1<hex.length;i+=2)out.push(parseInt(hex.slice(i,i+2),16));
  return out;
}

/** Parse pdfkit ToUnicode CMap into glyph-id → codepoint map (Identity-H style). */
function parseToUnicode(cmap:string):Map<number,string>{
  const map=new Map<number,string>();
  const decodeUnicode=(hex:string)=>{
    let s='';
    for(let i=0;i+3<hex.length;i+=4){
      const cp=parseInt(hex.slice(i,i+4),16);
      if(cp)s+=String.fromCodePoint(cp);
    }
    return s;
  };
  const bfchar=/beginbfchar([\s\S]*?)endbfchar/g;
  let block:RegExpExecArray|null;
  while((block=bfchar.exec(cmap))){
    const pair=/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let m:RegExpExecArray|null;
    while((m=pair.exec(block[1]))){
      map.set(parseInt(m[1],16),decodeUnicode(m[2]));
    }
  }
  const bfrange=/beginbfrange([\s\S]*?)endbfrange/g;
  while((block=bfrange.exec(cmap))){
    // Form: <start> <end> <dest>
    const range=/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let m:RegExpExecArray|null;
    while((m=range.exec(block[1]))){
      const start=parseInt(m[1],16);
      const end=parseInt(m[2],16);
      let cp=parseInt(m[3],16);
      for(let g=start;g<=end;g++,cp++){
        if(cp)map.set(g,String.fromCodePoint(cp));
      }
    }
    // Form used by pdfkit: <start> <end> [<u0> <u1> ...]
    const arrRange=/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]/g;
    while((m=arrRange.exec(block[1]))){
      const start=parseInt(m[1],16);
      const glyphs=[...m[3].matchAll(/<([0-9A-Fa-f]+)>/g)].map(x=>x[1]);
      glyphs.forEach((hex,i)=>{
        const s=decodeUnicode(hex);
        if(s)map.set(start+i,s);
      });
    }
  }
  return map;
}

/**
 * Extract plain text from a daily-log PDF.
 * Prefers `pdftotext` when installed; otherwise walks content streams via ToUnicode
 * (no network, works in CI without poppler).
 */
export function extractPdfText(pdf:Buffer):string{
  const dir=mkdtempSync(join(tmpdir(),'fs-pdf-'));
  const file=join(dir,'log.pdf');
  writeFileSync(file,pdf);
  try{
    const r=spawnSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
    if(r.status===0&&typeof r.stdout==='string'&&r.stdout.trim())return r.stdout;
  }catch{/* fall through */}
  finally{
    try{unlinkSync(file);}catch{/* ignore */}
  }

  const raw=pdf.toString('latin1');
  // Collect ToUnicode CMap stream bodies (deflate or plain).
  const maps:Map<number,string>[]=[];
  const tuRe=/\/ToUnicode\s+(\d+)\s+0\s+R/g;
  let tu:RegExpExecArray|null;
  {
    const objRe=/(\d+)\s+0\s+obj/g;
    let om:RegExpExecArray|null;
    const byNum=new Map<number,string>();
    while((om=objRe.exec(raw))){
      const num=parseInt(om[1],10);
      const start=om.index+om[0].length;
      const end=raw.indexOf('endobj',start);
      if(end>start)byNum.set(num,raw.slice(start,end));
    }
    while((tu=tuRe.exec(raw))){
      const body=byNum.get(parseInt(tu[1],10));
      if(!body)continue;
      const streamMatch=body.match(/stream\r?\n([\s\S]*?)\r?\nendstream/);
      if(!streamMatch)continue;
      let bytes=Buffer.from(streamMatch[1],'latin1');
      if(/\/Filter\s*\/FlateDecode/.test(body)){
        try{bytes=Buffer.from(inflateSync(bytes));}catch{continue;}
      }
      maps.push(parseToUnicode(bytes.toString('utf8')));
    }
  }
  const glyphMap=maps[0]??new Map<number,string>();

  // Page content streams (deflated): hex glyph runs shown with Tj
  const lines:string[]=[];
  const objRe=/(\d+)\s+0\s+obj([\s\S]*?)endobj/g;
  let om:RegExpExecArray|null;
  while((om=objRe.exec(raw))){
    const body=om[2];
    if(!/\/Filter\s*\/FlateDecode/.test(body))continue;
    const streamMatch=body.match(/stream\r?\n([\s\S]*?)\r?\nendstream/);
    if(!streamMatch)continue;
    let content:string;
    try{content=inflateSync(Buffer.from(streamMatch[1],'latin1')).toString('latin1');}
    catch{continue;}
    if(!/Tj|TJ/.test(content))continue;
    const decodeHexRun=(hex:string)=>{
      const glyphs=hexToBytes(hex);
      let s='';
      for(let i=0;i+1<glyphs.length;i+=2){
        const gid=(glyphs[i]<<8)|glyphs[i+1];
        s+=glyphMap.get(gid)??'';
      }
      return s;
    };
    // Simple show: <aabb...> Tj
    const show=/<([0-9A-Fa-f]+)>\s*Tj/g;
    let sm:RegExpExecArray|null;
    while((sm=show.exec(content))){
      const s=decodeHexRun(sm[1]);
      if(s)lines.push(s);
    }
    // pdfkit array show: [<aabb> 12 <ccdd...> 0] TJ
    const arrShow=/\[([\s\S]*?)\]\s*TJ/g;
    while((sm=arrShow.exec(content))){
      let s='';
      for(const hex of sm[1].matchAll(/<([0-9A-Fa-f]+)>/g))s+=decodeHexRun(hex[1]);
      if(s)lines.push(s);
    }
  }
  return lines.join('\n');
}
