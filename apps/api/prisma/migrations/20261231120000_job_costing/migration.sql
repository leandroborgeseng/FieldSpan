-- Additive, idempotent: N3 job costing (cost codes, budget, links) + CO number counter.

CREATE TABLE IF NOT EXISTS "CostCode" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "projectId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "budgetedCents" DECIMAL(20,0) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    CONSTRAINT "CostCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CostCode_id_orgId_key" ON "CostCode"("id", "orgId");
CREATE UNIQUE INDEX IF NOT EXISTS "CostCode_orgId_projectId_code_key" ON "CostCode"("orgId", "projectId", "code");
CREATE INDEX IF NOT EXISTS "CostCode_orgId_createdAt_idx" ON "CostCode"("orgId", "createdAt");
CREATE INDEX IF NOT EXISTS "CostCode_orgId_projectId_idx" ON "CostCode"("orgId", "projectId");

CREATE TABLE IF NOT EXISTS "ProjectChangeOrderCounter" (
    "orgId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "ProjectChangeOrderCounter_pkey" PRIMARY KEY ("orgId", "projectId")
);

-- Optional cost-code links (additive columns).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Timesheet' AND column_name = 'costCodeId'
  ) THEN
    ALTER TABLE "Timesheet" ADD COLUMN "costCodeId" TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'MaterialUsage' AND column_name = 'costCodeId'
  ) THEN
    ALTER TABLE "MaterialUsage" ADD COLUMN "costCodeId" TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'PurchaseOrder' AND column_name = 'costCodeId'
  ) THEN
    ALTER TABLE "PurchaseOrder" ADD COLUMN "costCodeId" TEXT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Timesheet_orgId_costCodeId_idx" ON "Timesheet"("orgId", "costCodeId");
CREATE INDEX IF NOT EXISTS "MaterialUsage_orgId_costCodeId_idx" ON "MaterialUsage"("orgId", "costCodeId");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_orgId_costCodeId_idx" ON "PurchaseOrder"("orgId", "costCodeId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CostCode_orgId_fkey') THEN
    ALTER TABLE "CostCode"
      ADD CONSTRAINT "CostCode_orgId_fkey"
      FOREIGN KEY ("orgId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CostCode_projectId_orgId_fkey') THEN
    ALTER TABLE "CostCode"
      ADD CONSTRAINT "CostCode_projectId_orgId_fkey"
      FOREIGN KEY ("projectId", "orgId") REFERENCES "Project"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectChangeOrderCounter_orgId_fkey') THEN
    ALTER TABLE "ProjectChangeOrderCounter"
      ADD CONSTRAINT "ProjectChangeOrderCounter_orgId_fkey"
      FOREIGN KEY ("orgId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectChangeOrderCounter_projectId_orgId_fkey') THEN
    ALTER TABLE "ProjectChangeOrderCounter"
      ADD CONSTRAINT "ProjectChangeOrderCounter_projectId_orgId_fkey"
      FOREIGN KEY ("projectId", "orgId") REFERENCES "Project"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Timesheet_costCodeId_orgId_fkey') THEN
    ALTER TABLE "Timesheet"
      ADD CONSTRAINT "Timesheet_costCodeId_orgId_fkey"
      FOREIGN KEY ("costCodeId", "orgId") REFERENCES "CostCode"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MaterialUsage_costCodeId_orgId_fkey') THEN
    ALTER TABLE "MaterialUsage"
      ADD CONSTRAINT "MaterialUsage_costCodeId_orgId_fkey"
      FOREIGN KEY ("costCodeId", "orgId") REFERENCES "CostCode"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseOrder_costCodeId_orgId_fkey') THEN
    ALTER TABLE "PurchaseOrder"
      ADD CONSTRAINT "PurchaseOrder_costCodeId_orgId_fkey"
      FOREIGN KEY ("costCodeId", "orgId") REFERENCES "CostCode"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
END $$;

-- Seed counters from existing change orders so numbering continues without collision.
INSERT INTO "ProjectChangeOrderCounter" ("orgId", "projectId", "nextNumber")
SELECT "orgId", "projectId", COALESCE(MAX("coNumber"), 0) + 1
FROM "ChangeOrder"
GROUP BY "orgId", "projectId"
ON CONFLICT ("orgId", "projectId") DO NOTHING;
