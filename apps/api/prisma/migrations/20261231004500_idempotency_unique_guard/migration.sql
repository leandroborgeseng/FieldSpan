-- Additive / idempotent: reaffirm unique claim key used to serialize concurrent Idempotency-Key requests (Postgres 23505 / Prisma P2002).
CREATE UNIQUE INDEX IF NOT EXISTS "IdempotencyRecord_orgId_userId_key_key"
  ON "IdempotencyRecord"("orgId", "userId", "key");

CREATE INDEX IF NOT EXISTS "IdempotencyRecord_orgId_createdAt_idx"
  ON "IdempotencyRecord"("orgId", "createdAt");
