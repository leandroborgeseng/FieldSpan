-- Additive idempotency store for offline sync (timesheets / JHA / writes).
CREATE TABLE IF NOT EXISTS "IdempotencyRecord" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "response" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IdempotencyRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "IdempotencyRecord_orgId_userId_key_key"
  ON "IdempotencyRecord"("orgId", "userId", "key");

CREATE INDEX IF NOT EXISTS "IdempotencyRecord_orgId_createdAt_idx"
  ON "IdempotencyRecord"("orgId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'IdempotencyRecord_orgId_fkey'
  ) THEN
    ALTER TABLE "IdempotencyRecord"
      ADD CONSTRAINT "IdempotencyRecord_orgId_fkey"
      FOREIGN KEY ("orgId") REFERENCES "Organisation"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
