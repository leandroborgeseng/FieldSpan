-- Additive, idempotent: change orders (N2) + contract value history.
-- Never deletes or alters existing project.contractValue (original remains).

CREATE TABLE IF NOT EXISTS "ChangeOrder" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "projectId" TEXT NOT NULL,
    "coNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "scheduleImpactDays" INTEGER NOT NULL DEFAULT 0,
    "lines" JSONB NOT NULL,
    "costTotalCents" DECIMAL(20,0) NOT NULL,
    "priceTotalCents" DECIMAL(20,0) NOT NULL,
    "attachments" JSONB,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "decisionNote" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    CONSTRAINT "ChangeOrder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ChangeOrder_id_orgId_key" ON "ChangeOrder"("id", "orgId");
CREATE UNIQUE INDEX IF NOT EXISTS "ChangeOrder_orgId_projectId_coNumber_key" ON "ChangeOrder"("orgId", "projectId", "coNumber");
CREATE INDEX IF NOT EXISTS "ChangeOrder_orgId_createdAt_idx" ON "ChangeOrder"("orgId", "createdAt");
CREATE INDEX IF NOT EXISTS "ChangeOrder_orgId_status_idx" ON "ChangeOrder"("orgId", "status");

CREATE TABLE IF NOT EXISTS "ProjectContractValueHistory" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "changeOrderId" TEXT,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromCents" DECIMAL(20,0) NOT NULL,
    "toCents" DECIMAL(20,0) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProjectContractValueHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ProjectContractValueHistory_orgId_projectId_createdAt_idx"
  ON "ProjectContractValueHistory"("orgId", "projectId", "createdAt");
CREATE INDEX IF NOT EXISTS "ProjectContractValueHistory_orgId_createdAt_idx"
  ON "ProjectContractValueHistory"("orgId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChangeOrder_orgId_fkey') THEN
    ALTER TABLE "ChangeOrder"
      ADD CONSTRAINT "ChangeOrder_orgId_fkey"
      FOREIGN KEY ("orgId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ChangeOrder_projectId_orgId_fkey') THEN
    ALTER TABLE "ChangeOrder"
      ADD CONSTRAINT "ChangeOrder_projectId_orgId_fkey"
      FOREIGN KEY ("projectId", "orgId") REFERENCES "Project"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectContractValueHistory_orgId_fkey') THEN
    ALTER TABLE "ProjectContractValueHistory"
      ADD CONSTRAINT "ProjectContractValueHistory_orgId_fkey"
      FOREIGN KEY ("orgId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectContractValueHistory_projectId_orgId_fkey') THEN
    ALTER TABLE "ProjectContractValueHistory"
      ADD CONSTRAINT "ProjectContractValueHistory_projectId_orgId_fkey"
      FOREIGN KEY ("projectId", "orgId") REFERENCES "Project"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProjectContractValueHistory_changeOrderId_orgId_fkey') THEN
    ALTER TABLE "ProjectContractValueHistory"
      ADD CONSTRAINT "ProjectContractValueHistory_changeOrderId_orgId_fkey"
      FOREIGN KEY ("changeOrderId", "orgId") REFERENCES "ChangeOrder"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
END $$;
