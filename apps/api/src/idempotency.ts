/** Claim-first idempotency so concurrent requests with the same key run the handler once. */
export type IdempotencyRow={statusCode:number;response:unknown};

export type IdempotencyStore={
  find:(key:string)=>Promise<IdempotencyRow|null>;
  claim:(key:string,meta:{method:string;path:string})=>Promise<void>;
  complete:(key:string,response:unknown,statusCode?:number)=>Promise<void>;
  release:(key:string)=>Promise<void>;
  isUniqueViolation:(error:unknown)=>boolean;
  sleep?:(ms:number)=>Promise<void>;
};

/** Pending claim, unique race, or released-after-failure — map to HTTP 409 in the API layer. */
export class IdempotencyBusyError extends Error{
  constructor(message='Idempotency key is busy. Retry shortly.'){
    super(message);
    this.name='IdempotencyBusyError';
  }
}

const sleepDefault=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));

export async function withIdempotencyClaim<T>(
  key:string|undefined|null,
  meta:{method:string;path:string},
  store:IdempotencyStore,
  run:()=>Promise<T>,
  opts:{pollMs?:number;maxPolls?:number}={},
):Promise<T>{
  if(!key||typeof key!=='string'||key.length<8||key.length>120)return run();

  const pollMs=opts.pollMs??25;
  const maxPolls=opts.maxPolls??40;
  const sleep=store.sleep??sleepDefault;

  const waitForResult=async():Promise<T>=>{
    for(let i=0;i<maxPolls;i++){
      await sleep(pollMs);
      const row=await store.find(key);
      if(!row)throw new IdempotencyBusyError();
      if(row.statusCode!==0)return row.response as T;
    }
    const again=await store.find(key);
    if(again&&again.statusCode!==0)return again.response as T;
    throw new IdempotencyBusyError();
  };

  const existing=await store.find(key);
  if(existing){
    if(existing.statusCode!==0)return existing.response as T;
    return waitForResult();
  }

  try{
    await store.claim(key,meta);
  }catch(e){
    if(store.isUniqueViolation(e))return waitForResult();
    throw e;
  }

  try{
    const result=await run();
    await store.complete(key,result,201);
    return result;
  }catch(e){
    await store.release(key).catch(()=>{});
    throw e;
  }
}
