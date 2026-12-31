/**
 * Integration: PO create requires receivedQty; UI default 0 is accepted.
 * Skips when DATABASE_URL is unset.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {validateFields} from '@fieldspan/domain';
import {ZodError} from 'zod';

test('PO create payload without receivedQty fails schema validation',()=>{
  let caught:unknown;
  try{
    validateFields('purchase-orders',{
      projectId:'p1',supplierId:'s1',materialId:'m1',requiredDate:'2026-12-31',
      quantity:10,unitCost:5,notes:null,costCodeId:null,
    });
  }catch(e){caught=e;}
  assert.ok(caught instanceof ZodError);
  assert.ok((caught as ZodError).issues.some(i=>i.path.includes('receivedQty')));
});

test('PO create payload with receivedQty:0 passes schema validation',()=>{
  const data=validateFields('purchase-orders',{
    projectId:'p1',supplierId:'s1',materialId:'m1',requiredDate:'2026-12-31',
    quantity:10,unitCost:5,receivedQty:0,notes:null,costCodeId:null,
  });
  assert.equal(data.receivedQty,0);
  assert.equal(data.quantity,10);
});

const url=process.env.DATABASE_URL;
const run=url?test:test.skip;

run('PO create with receivedQty 0 persists against Postgres',async()=>{
  const db=new PrismaClient();
  const orgId='zzteste-po-org';
  const projectId='zzteste-po-project';
  const supplierId='zzteste-po-supplier';
  const materialId='zzteste-po-material';
  const poId='zzteste-po-row';
  try{
    await db.$executeRawUnsafe(`
      INSERT INTO "Organisation" ("id","name","province","timezone","currency","language","createdAt")
      VALUES ($1,'ZZTESTE PO Org','Ontario','America/Toronto','CAD','en-CA',NOW())
      ON CONFLICT ("id") DO NOTHING`,orgId);
    await db.$executeRawUnsafe(`
      INSERT INTO "Project" ("id","orgId","createdAt","updatedAt","createdBy","version","name","code","city","province","startDate","endDate","contractValue","units","status")
      VALUES ($1,$2,NOW(),NOW(),'seed',1,'ZZTESTE PO Project','ZZ-PO','Toronto','Ontario','2026-01-01','2026-12-31',1000,'Metric','ACTIVE')
      ON CONFLICT ("id") DO NOTHING`,projectId,orgId);
    await db.$executeRawUnsafe(`
      INSERT INTO "Supplier" ("id","orgId","createdAt","updatedAt","createdBy","version","name","city","province","status")
      VALUES ($1,$2,NOW(),NOW(),'seed',1,'ZZTESTE Supplier','Toronto','Ontario','ACTIVE')
      ON CONFLICT ("id") DO NOTHING`,supplierId,orgId);
    await db.$executeRawUnsafe(`
      INSERT INTO "Material" ("id","orgId","createdAt","updatedAt","createdBy","version","code","name","unit","unitCost","status")
      VALUES ($1,$2,NOW(),NOW(),'seed',1,'ZZ-MAT','ZZTESTE Mat','each',5,'ACTIVE')
      ON CONFLICT ("id") DO NOTHING`,materialId,orgId);
    await db.$executeRawUnsafe(`DELETE FROM "PurchaseOrder" WHERE "id"=$1`,poId);
    const validated=validateFields('purchase-orders',{
      projectId,supplierId,materialId,requiredDate:'2026-12-31',
      quantity:10,unitCost:5,receivedQty:0,notes:null,costCodeId:null,
    });
    assert.equal(validated.receivedQty,0);
    await db.purchaseOrder.create({
      data:{
        id:poId,orgId,createdBy:'seed',version:1,
        projectId,supplierId,materialId,
        requiredDate:'2026-12-31',
        quantity:validated.quantity as number,
        unitCost:validated.unitCost as number,
        receivedQty:validated.receivedQty as number,
        amountCents:5000,
        status:'DRAFT',
        poNumber:99001,
      },
    });
    const row=await db.purchaseOrder.findUnique({where:{id:poId}});
    assert.equal(Number(row?.receivedQty),0);
  }finally{
    await db.$executeRawUnsafe(`DELETE FROM "PurchaseOrder" WHERE "id"=$1`,poId);
    await db.$executeRawUnsafe(`DELETE FROM "Material" WHERE "id"=$1`,materialId);
    await db.$executeRawUnsafe(`DELETE FROM "Supplier" WHERE "id"=$1`,supplierId);
    await db.$executeRawUnsafe(`DELETE FROM "Project" WHERE "id"=$1`,projectId);
    await db.$executeRawUnsafe(`DELETE FROM "Organisation" WHERE "id"=$1`,orgId);
    await db.$disconnect();
  }
});
