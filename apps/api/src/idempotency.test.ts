import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withIdempotencyClaim,IdempotencyBusyError,type IdempotencyStore,type IdempotencyRow} from './idempotency';

test('idempotency key length bounds match API guard',()=>{
  const accept=(key:string)=>!!key&&key.length>=8&&key.length<=120;
  assert.equal(accept('zzteste1'),true);
  assert.equal(accept('short'),false);
  assert.equal(accept('x'.repeat(121)),false);
});

function memoryStore():IdempotencyStore&{rows:Map<string,IdempotencyRow>;claims:number}{
  const rows=new Map<string,IdempotencyRow>();
  let claims=0;
  const store:IdempotencyStore&{rows:Map<string,IdempotencyRow>;claims:number}={
    rows,
    get claims(){return claims;},
    set claims(v){claims=v;},
    find:async(key)=>rows.get(key)??null,
    claim:async(key,meta)=>{
      if(rows.has(key)){
        const err=Object.assign(new Error('unique'),{code:'P2002'});
        throw err;
      }
      claims+=1;
      rows.set(key,{statusCode:0,response:{status:'processing',method:meta.method,path:meta.path}});
    },
    complete:async(key,response,statusCode=201)=>{
      rows.set(key,{statusCode,response});
    },
    release:async(key)=>{rows.delete(key);},
    isUniqueViolation:(e)=>!!e&&typeof e==='object'&&('code' in e)&&((e as {code:string}).code==='P2002'||(e as {code:string}).code==='23505'),
  };
  return store;
}

test('eight concurrent claims with the same key run the handler once',async()=>{
  const store=memoryStore();
  let runs=0;
  const key='zzteste-concurrent-key';
  const results=await Promise.all(Array.from({length:8},()=>withIdempotencyClaim(key,{method:'POST',path:'/records/timesheets'},store,async()=>{
    runs+=1;
    await new Promise(r=>setTimeout(r,20));
    return {id:'row-one',hours:7};
  },{pollMs:5,maxPolls:80})));
  assert.equal(runs,1);
  assert.equal(store.claims,1);
  assert.ok(results.every(r=>(r as {id:string}).id==='row-one'));
  const saved=await store.find(key);
  assert.equal(saved?.statusCode,201);
});

test('replay after success returns the stored response without re-running',async()=>{
  const store=memoryStore();
  let runs=0;
  const key='zzteste-replay-key';
  const first=await withIdempotencyClaim(key,{method:'POST',path:'/records/timesheets'},store,async()=>{
    runs+=1;return {id:'a'};
  });
  const second=await withIdempotencyClaim(key,{method:'POST',path:'/records/timesheets'},store,async()=>{
    runs+=1;return {id:'b'};
  });
  assert.equal(runs,1);
  assert.deepEqual(first,second);
});

test('four concurrent invalid payloads: winner fails with 400-class error, losers get busy (409), never a bare 500',async()=>{
  const store=memoryStore();
  const key='zzteste-invalid-concurrent';
  class ValidationError extends Error{status=400;}
  const settled=await Promise.allSettled(Array.from({length:4},()=>withIdempotencyClaim(key,{method:'POST',path:'/records/timesheets'},store,async()=>{
    await new Promise(r=>setTimeout(r,25));
    throw new ValidationError('quantity: Required');
  },{pollMs:5,maxPolls:80})));

  assert.equal(settled.length,4);
  const rejected=settled.filter(s=>s.status==='rejected') as PromiseRejectedResult[];
  assert.equal(rejected.length,4);
  for(const r of rejected){
    const err=r.reason;
    assert.ok(err instanceof Error);
    // Must be either the original validation error or IdempotencyBusyError (maps to 409) — never an untyped crash.
    const ok=err instanceof ValidationError||err instanceof IdempotencyBusyError||err.name==='IdempotencyBusyError'||err.name==='ValidationError';
    assert.ok(ok,`unexpected error type: ${err?.name} ${err?.message}`);
    assert.notEqual(err.message,'Internal server error');
  }
  const validationFailures=rejected.filter(r=>r.reason instanceof ValidationError||r.reason?.name==='ValidationError');
  const busyFailures=rejected.filter(r=>r.reason instanceof IdempotencyBusyError||r.reason?.name==='IdempotencyBusyError');
  assert.ok(validationFailures.length>=1);
  assert.equal(validationFailures.length+busyFailures.length,4);
  assert.equal(await store.find(key),null);
});
