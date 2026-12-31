/**
 * Concurrent CO numbering against local Postgres (ProjectChangeOrderCounter).
 * Skips when DATABASE_URL is unset.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {allocateNextCoNumber} from './change-order';

const url=process.env.DATABASE_URL;
const run=url?test:test.skip;

run('20 concurrent CO number allocations never duplicate',async()=>{
  const db=new PrismaClient();
  const orgId='zzteste-co-org';
  const projectId='zzteste-co-project';
  try{
    await db.$executeRawUnsafe(`
      INSERT INTO "Organisation" ("id","name","province","timezone","currency","language","createdAt")
      VALUES ($1,'ZZTESTE CO Org','Ontario','America/Toronto','CAD','en-CA',NOW())
      ON CONFLICT ("id") DO NOTHING`,orgId);
    await db.$executeRawUnsafe(`
      INSERT INTO "Project" ("id","orgId","createdAt","updatedAt","createdBy","version","name","code","city","province","startDate","endDate","contractValue","units","status")
      VALUES ($1,$2,NOW(),NOW(),'seed',1,'ZZTESTE CO Project','ZZ-CO','Toronto','Ontario','2026-01-01','2026-12-31',1000,'Metric','ACTIVE')
      ON CONFLICT ("id") DO NOTHING`,projectId,orgId);
    await db.$executeRawUnsafe(`DELETE FROM "ProjectChangeOrderCounter" WHERE "orgId"=$1 AND "projectId"=$2`,orgId,projectId);

    const results=await Promise.all(
      Array.from({length:20},()=>allocateNextCoNumber((s,...v)=>db.$queryRaw(s,...v),orgId,projectId)),
    );
    assert.equal(results.length,20);
    assert.equal(new Set(results).size,20);
    assert.deepEqual([...results].sort((a,b)=>a-b),Array.from({length:20},(_,i)=>i+1));
  }finally{
    await db.$executeRawUnsafe(`DELETE FROM "ProjectChangeOrderCounter" WHERE "orgId"=$1`,orgId);
    await db.$executeRawUnsafe(`DELETE FROM "Project" WHERE "id"=$1`,projectId);
    await db.$executeRawUnsafe(`DELETE FROM "Organisation" WHERE "id"=$1`,orgId);
    await db.$disconnect();
  }
});
