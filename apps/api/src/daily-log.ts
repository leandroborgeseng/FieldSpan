/** Pure helpers for daily logs: labour pull, weather, PDF, close/reopen rules. */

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

/** Minimal single-page PDF (Helvetica) without paid services or native deps. */
export function buildDailyLogPdf(input:DailyLogPdfInput):Buffer{
  const lines:string[]=[];
  const push=(s:string)=>{for(const part of wrap(s,90))lines.push(part);};
  push('FieldSpan — Daily log');
  push(input.projectName+' ('+input.projectCode+')');
  push('Date: '+input.workDate+(input.locationName?' · '+input.locationName:''));
  push('Status: '+input.status+(input.authorName?' · Author: '+input.authorName:''));
  push('');
  push('Weather ('+input.weatherSource+'): '+(input.weatherSummary||'—')+(input.weatherTempC!=null?' · '+input.weatherTempC+' °C':''));
  if(input.weatherNotes)push(input.weatherNotes);
  push('');
  push('Labour on site');
  if(!input.labour.length)push('  (none from submitted/approved timesheets)');
  for(const e of input.labour){
    push('  - '+e.workerName+' · '+e.trade+' · '+(e.payMode==='HOURLY'?e.hours+' h':e.quantity+' units')+' · '+e.status);
  }
  if(input.labourNotes)push('Labour notes: '+input.labourNotes);
  push('');
  push('Activities: '+(input.activities||'—'));
  push('Equipment received: '+(input.equipmentReceived||'—'));
  push('Materials received: '+(input.materialsReceived||'—'));
  push('Occurrences / delays: '+(input.occurrences||'—')+(input.occurrenceCategory?' ['+input.occurrenceCategory+']':'')+(input.occurrenceImpact?' impact '+input.occurrenceImpact:''));
  push('Visitors / inspections: '+(input.visitors||'—'));
  push('');
  push('Photos');
  if(!input.photos?.length)push('  (none)');
  else for(const p of input.photos)push('  - '+(p.fileName||'photo')+(p.caption?': '+p.caption:''));
  push('');
  push('Supervisor signature: '+(input.supervisorSignature||'—'));
  if(input.closedAt)push('Closed at: '+input.closedAt);

  const content=lines.map((line,i)=>{
    const y=792-50-(i*14);
    return `BT /F1 10 Tf 40 ${y} Td (${escapePdf(line)}) Tj ET`;
  }).join('\n');

  const objects:string[]=[];
  objects.push('1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj');
  objects.push('2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj');
  objects.push('3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources<< /Font<< /F1 5 0 R >> >> >>endobj');
  objects.push(`4 0 obj<< /Length ${Buffer.byteLength(content,'utf8')} >>stream\n${content}\nendstream endobj`);
  objects.push('5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj');

  let pdf='%PDF-1.4\n';
  const offsets=[0];
  for(const obj of objects){
    offsets.push(Buffer.byteLength(pdf,'utf8'));
    pdf+=obj+'\n';
  }
  const xref=Buffer.byteLength(pdf,'utf8');
  pdf+=`xref\n0 ${objects.length+1}\n`;
  pdf+='0000000000 65535 f \n';
  for(let i=1;i<offsets.length;i++)pdf+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
  pdf+=`trailer<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf,'utf8');
}

function escapePdf(s:string){
  return s.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)').replace(/[^\x20-\x7E]/g,'?');
}
function wrap(s:string,width:number){
  const out:string[]=[];
  let rest=s;
  while(rest.length>width){
    let cut=rest.lastIndexOf(' ',width);
    if(cut<20)cut=width;
    out.push(rest.slice(0,cut));
    rest=rest.slice(cut).trimStart();
  }
  out.push(rest);
  return out;
}
