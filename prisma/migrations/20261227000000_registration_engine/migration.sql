ALTER TYPE "RegistrationStatus" RENAME VALUE 'PENDING_PAYMENT' TO 'RESERVED';
ALTER TABLE "FeeRule" ADD COLUMN "ratingMin" INTEGER, ADD COLUMN "ratingMax" INTEGER;
ALTER TABLE "Registration" ADD COLUMN "feeBreakdown" JSONB NOT NULL DEFAULT '[]';

UPDATE "Registration" SET "status" = 'EXPIRED', "updatedAt" = CURRENT_TIMESTAMP
WHERE "status" = 'RESERVED' AND ("reservedUntil" IS NULL OR "reservedUntil" <= CURRENT_TIMESTAMP);

CREATE UNIQUE INDEX IF NOT EXISTS "Registration_one_active_per_user_tournament_key"
ON "Registration" ("userId", "tournamentId") WHERE "status" IN ('RESERVED', 'CONFIRMED');
