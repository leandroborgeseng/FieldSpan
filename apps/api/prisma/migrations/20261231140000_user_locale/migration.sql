-- Additive, idempotent: per-user UI locale preference (nullable).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'locale'
  ) THEN
    ALTER TABLE "User" ADD COLUMN "locale" TEXT;
  END IF;
END $$;
