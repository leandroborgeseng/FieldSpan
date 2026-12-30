/** Integration checks against an isolated, explicitly seeded database. */
import assert from 'node:assert/strict';
const base=process.env.TEST_API_URL||'http://127.0.0.1:4000/api';
function client(){
 let cookies={};
 return async (path,{method='GET',data,status=200,headers={}}={})=>{
  const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',cookie:Object.entries(cookies).map(([k,v])=>k+'='+v).join('; '),...headers},body:data===undefined?undefined:JSON.stringify(data)});
  for(const set of response.headers.getSetCookie()){const [pair]=set.split(';');const i=pair.indexOf('=');cookies[pair.slice(0,i)]=pair.slice(i+1);}
  const content=response.headers.get('content-type')||'';
  const result=content.includes('json')?await response.json():await response.text();
  assert.equal(response.status,status,method+' '+path+' '+JSON.stringify(result).slice(0,250));
  return result;
 };
}
const admin=client(),worker=client(),outsider=client(),anonymous=client();
await anonymous('/workspace/overview',{status:401});
await admin('/auth/login',{method:'POST',data:{email:process.env.SEED_ADMIN_EMAIL,password:process.env.SEED_ADMIN_PASSWORD},status:201});
const me=await admin('/auth/me');assert.equal(me.role,'ADMIN');
const overview=await admin('/workspace/overview');assert.ok(overview.projectCount>=4);
const list=await admin('/records/timesheets');assert.ok(list.items.length>=4);
await admin('/auth/refresh',{method:'POST',status:201});
await admin('/auth/me');
await worker('/auth/login',{method:'POST',data:{email:'worker1@demo.example',password:process.env.SEED_WORKER_PASSWORD},status:201});
const w=await worker('/auth/me');assert.equal(w.role,'WORKER');
const options=await worker('/records/timesheets/options');assert.equal(options.workerId.length,1);
const workerTimes=await worker('/records/timesheets');assert.ok(workerTimes.items.every(x=>x.workerId===w.workerId));
await worker('/workspace/users',{status:403});
const item=await worker('/records/timesheets',{method:'POST',status:201,data:{data:{projectId:options.projectId[0].id,workerId:w.workerId,workDate:new Date().toISOString().slice(0,10),payMode:'HOURLY',hours:8,quantity:0,rate:9999,notes:'Integration test'}}});
assert.equal(Number(item.amountCents),28000,'worker supplied rate must be overridden');
const submitted=await worker('/records/timesheets/'+item.id+'/transition',{method:'POST',status:201,data:{version:item.version,status:'SUBMITTED'}});
await worker('/records/timesheets/'+item.id+'/transition',{method:'POST',status:409,data:{version:submitted.version,status:'APPROVED'}});
const approved=await admin('/records/timesheets/'+item.id+'/transition',{method:'POST',status:201,data:{version:submitted.version,status:'APPROVED'}});
assert.equal(approved.status,'APPROVED');
await admin('/records/timesheets/'+item.id,{method:'PATCH',status:409,data:{version:approved.version,data:{hours:9}}});
const summaries=await worker('/workspace/timesheet-summary?from=2020-01-01&to=2099-01-01');assert.ok(summaries.rows.every(x=>x.worker===w.name));
const jha=await worker('/records/safety',{method:'POST',status:201,data:{data:{projectId:options.projectId[0].id,workerId:w.workerId,workDate:new Date().toISOString().slice(0,10),activity:'Integration test assessment',hazards:'Demo hazards',controls:'Demo controls',risk:'LOW',inspection:true,acknowledged:true}}});
const signed=await worker('/records/safety/'+jha.id+'/transition',{method:'POST',status:201,data:{version:jha.version,status:'SUBMITTED'}});assert.ok(signed.signedAt);
const doc=await worker('/records/documents',{method:'POST',status:201,data:{data:{projectId:options.projectId[0].id,workerId:w.workerId,name:'Test document',kind:'Photo'}}});
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XW1sAAAAASUVORK5CYII=';
const attached=await worker('/records/documents/'+doc.id+'/attachment',{method:'POST',status:201,data:{fileName:'sample.png',mimeType:'image/png',base64:png,version:doc.version}});assert.equal(attached.fileName,'sample.png');
await worker('/records/documents/'+doc.id+'/attachment');
const foreign=await admin('/records/projects');await outsider('/auth/login',{method:'POST',status:201,data:{email:process.env.TEST_OUTSIDE_EMAIL,password:process.env.TEST_OUTSIDE_PASSWORD}});
await outsider('/records/projects/'+foreign.items[0].id,{status:404});assert.equal((await outsider('/records/projects')).total,0);
await outsider('/records/locations',{method:'POST',status:400,data:{data:{projectId:foreign.items[0].id,kind:'Building',name:'Cross tenant',area:0,unit:'sq ft'}}});
const po=(await admin('/records/purchase-orders')).items.find(x=>x.status==='SUBMITTED');assert.ok(po);
const approvePo=await admin('/records/purchase-orders/'+po.id+'/transition',{method:'POST',status:201,data:{version:po.version,status:'APPROVED'}});
const ordered=await admin('/records/purchase-orders/'+po.id+'/transition',{method:'POST',status:201,data:{version:approvePo.version,status:'ORDERED'}});
const partial=await admin('/records/purchase-orders/'+po.id+'/transition',{method:'POST',status:201,data:{version:ordered.version,status:'PART_RECEIVED',receivedQty:60}});
const received=await admin('/records/purchase-orders/'+po.id+'/transition',{method:'POST',status:201,data:{version:partial.version,status:'RECEIVED',receivedQty:120}});
assert.equal(received.status,'RECEIVED');
const from='2020-01-01',to='2099-01-01';const csv=await admin('/workspace/payroll.csv?from='+from+'&to='+to);assert.ok(csv.includes('Gross CAD'));
assert.ok((await admin('/workspace/audit')).some(x=>x.action==='TRANSITION'));
await worker('/auth/logout',{method:'POST',status:201});await worker('/auth/me',{status:401});
console.log('PASS: authentication, refresh, roles, tenant isolation, hourly rate protection, approval locking, purchase receiving, weekly summary, safety sign-off, attachment, CSV export, audit, logout.');
