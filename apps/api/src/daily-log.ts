/** Pure helpers for daily logs: labour pull, weather, PDF, close/reopen rules. */

import PDFDocument from 'pdfkit';
import {existsSync,mkdtempSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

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
      doc.registerFont('Body',font);
      doc.font('Body').fontSize(14).text('FieldSpan — Daily log');
      doc.moveDown(0.4);
      doc.fontSize(11);
      const line=(s:string)=>doc.text(s,{width:516});
      line(input.projectName+' ('+input.projectCode+')');
      line('Date: '+input.workDate+(input.locationName?' · '+input.locationName:''));
      line('Status: '+input.status+(input.authorName?' · Author: '+input.authorName:''));
      doc.moveDown(0.3);
      line('Weather ('+input.weatherSource+'): '+(input.weatherSummary||'—')+(input.weatherTempC!=null?' · '+input.weatherTempC+' °C':''));
      if(input.weatherNotes)line(input.weatherNotes);
      doc.moveDown(0.3);
      line('Labour on site');
      if(!input.labour.length)line('  (none from submitted/approved timesheets)');
      for(const e of input.labour){
        line('  - '+e.workerName+' · '+e.trade+' · '+(e.payMode==='HOURLY'?e.hours+' h':e.quantity+' units')+' · '+e.status);
      }
      if(input.labourNotes)line('Labour notes: '+input.labourNotes);
      doc.moveDown(0.3);
      line('Activities: '+(input.activities||'—'));
      line('Equipment received: '+(input.equipmentReceived||'—'));
      line('Materials received: '+(input.materialsReceived||'—'));
      line('Occurrences / delays: '+(input.occurrences||'—')+(input.occurrenceCategory?' ['+input.occurrenceCategory+']':'')+(input.occurrenceImpact?' impact '+input.occurrenceImpact:''));
      line('Visitors / inspections: '+(input.visitors||'—'));
      doc.moveDown(0.3);
      line('Photos');
      if(!input.photos?.length)line('  (none)');
      else for(const p of input.photos)line('  - '+(p.fileName||'photo')+(p.caption?': '+p.caption:''));
      doc.moveDown(0.3);
      line('Supervisor signature: '+(input.supervisorSignature||'—'));
      if(input.closedAt)line('Closed at: '+input.closedAt);
      doc.end();
    }catch(e){reject(e);}
  });
}

/** Extract plain text from a daily-log PDF (prefers pdftotext; falls back to embedded Unicode hex). */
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
  const parts:string[]=[];
  const hexRe=/<((?:FEFF|feff)[0-9A-Fa-f]+)>/g;
  let m:RegExpExecArray|null;
  const raw=pdf.toString('binary');
  while((m=hexRe.exec(raw))){
    const hex=m[1];
    let s='';
    for(let i=0;i<hex.length;i+=4){
      const code=parseInt(hex.slice(i,i+4),16);
      if(code&&code!==0xfeff)s+=String.fromCharCode(code);
    }
    if(s)parts.push(s);
  }
  return parts.join('\n');
}
