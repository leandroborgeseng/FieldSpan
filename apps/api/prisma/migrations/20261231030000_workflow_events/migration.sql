-- Additive, idempotent: workflow decision timeline (never deletes existing data).
CREATE TABLE IF NOT EXISTS "WorkflowEvent" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkflowEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "WorkflowEvent_orgId_recordId_createdAt_idx"
  ON "WorkflowEvent"("orgId", "recordId", "createdAt");

CREATE INDEX IF NOT EXISTS "WorkflowEvent_orgId_createdAt_idx"
  ON "WorkflowEvent"("orgId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'WorkflowEvent_orgId_fkey'
  ) THEN
    ALTER TABLE "WorkflowEvent"
      ADD CONSTRAINT "WorkflowEvent_orgId_fkey"
      FOREIGN KEY ("orgId") REFERENCES "Organisation"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- Optional readable PO number (nullable; backfilled only when missing).
ALTER TABLE "PurchaseOrder" ADD COLUMN IF NOT EXISTS "poNumber" INTEGER;

WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "orgId" ORDER BY "createdAt", id) AS n
  FROM "PurchaseOrder"
  WHERE "poNumber" IS NULL
)
UPDATE "PurchaseOrder" p
SET "poNumber" = numbered.n
FROM numbered
WHERE p.id = numbered.id AND p."poNumber" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrder_orgId_poNumber_key"
  ON "PurchaseOrder"("orgId", "poNumber");
