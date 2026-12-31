-- Additive, idempotent: daily site logs (N1). Never deletes or alters existing data.
CREATE TABLE IF NOT EXISTS "DailyLog" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "projectId" TEXT NOT NULL,
    "locationId" TEXT,
    "workDate" TEXT NOT NULL,
    "weatherSource" TEXT NOT NULL DEFAULT 'NONE',
    "weatherSummary" TEXT,
    "weatherTempC" DECIMAL(20,4),
    "weatherNotes" TEXT,
    "labourNotes" TEXT,
    "labourSnapshot" JSONB,
    "activities" TEXT,
    "equipmentReceived" TEXT,
    "materialsReceived" TEXT,
    "occurrences" TEXT,
    "occurrenceCategory" TEXT,
    "occurrenceImpact" TEXT,
    "visitors" TEXT,
    "photoCaption" TEXT,
    "photos" JSONB,
    "supervisorSignature" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "decisionNote" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedBy" TEXT,
    "workerId" TEXT,
    CONSTRAINT "DailyLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DailyLog_id_orgId_key" ON "DailyLog"("id", "orgId");
CREATE UNIQUE INDEX IF NOT EXISTS "DailyLog_orgId_projectId_workDate_key" ON "DailyLog"("orgId", "projectId", "workDate");
CREATE INDEX IF NOT EXISTS "DailyLog_orgId_createdAt_idx" ON "DailyLog"("orgId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DailyLog_orgId_fkey') THEN
    ALTER TABLE "DailyLog"
      ADD CONSTRAINT "DailyLog_orgId_fkey"
      FOREIGN KEY ("orgId") REFERENCES "Organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DailyLog_projectId_orgId_fkey') THEN
    ALTER TABLE "DailyLog"
      ADD CONSTRAINT "DailyLog_projectId_orgId_fkey"
      FOREIGN KEY ("projectId", "orgId") REFERENCES "Project"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DailyLog_locationId_orgId_fkey') THEN
    ALTER TABLE "DailyLog"
      ADD CONSTRAINT "DailyLog_locationId_orgId_fkey"
      FOREIGN KEY ("locationId", "orgId") REFERENCES "Location"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DailyLog_workerId_orgId_fkey') THEN
    ALTER TABLE "DailyLog"
      ADD CONSTRAINT "DailyLog_workerId_orgId_fkey"
      FOREIGN KEY ("workerId", "orgId") REFERENCES "Worker"("id", "orgId") ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
END $$;
