-- CreateEnum
CREATE TYPE "TournamentMode" AS ENUM ('ONLINE', 'IN_PERSON');

-- CreateEnum
CREATE TYPE "TimeControl" AS ENUM ('CLASSICAL', 'RAPID', 'BLITZ');

-- CreateEnum
CREATE TYPE "TournamentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELED');

-- CreateEnum
CREATE TYPE "StoredFileKind" AS ENUM ('TOURNAMENT_FILE', 'ORGANIZER_LOGO');

-- CreateEnum
CREATE TYPE "TournamentFileRole" AS ENUM ('REGULATIONS', 'SCHEDULE', 'PRIZES', 'POSTER', 'OTHER');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELED', 'EXPIRED');

-- CreateTable
CREATE TABLE "Organizer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "nameEn" TEXT,
    "bio" TEXT,
    "contactPhone" TEXT,
    "contactTelegram" TEXT,
    "logoFileId" TEXT,
    "defaultCommissionPercent" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Organizer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tournament" (
    "id" TEXT NOT NULL,
    "organizerId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titleFa" TEXT NOT NULL,
    "titleEn" TEXT,
    "descriptionFa" TEXT,
    "descriptionEn" TEXT,
    "mode" "TournamentMode" NOT NULL,
    "timeControl" "TimeControl" NOT NULL,
    "cityId" TEXT,
    "venueText" TEXT,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "registrationOpensAt" TIMESTAMPTZ(3) NOT NULL,
    "registrationClosesAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "TournamentStatus" NOT NULL DEFAULT 'DRAFT',
    "chessResultsUrl" TEXT,
    "commissionPercentOverride" INTEGER,
    "requiredFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "womenOnly" BOOLEAN NOT NULL DEFAULT false,
    "seniorsMinAge" INTEGER,
    "maxAge" INTEGER,
    "ratingMin" INTEGER,
    "ratingMax" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentSection" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "nameEn" TEXT,
    "capacity" INTEGER NOT NULL,
    "womenOnly" BOOLEAN NOT NULL DEFAULT false,
    "seniorsMinAge" INTEGER,
    "maxAge" INTEGER,
    "ratingMin" INTEGER,
    "ratingMax" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TournamentSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeRule" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "labelFa" TEXT NOT NULL,
    "labelEn" TEXT,
    "amountToman" INTEGER NOT NULL,
    "priority" INTEGER NOT NULL,
    "hostCityOnly" BOOLEAN NOT NULL DEFAULT false,
    "gender" "Gender",
    "maxAge" INTEGER,
    "minAge" INTEGER,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FeeRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DormType" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "nameEn" TEXT,
    "priceToman" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "descriptionFa" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DormType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoredFile" (
    "id" TEXT NOT NULL,
    "kind" "StoredFileKind" NOT NULL,
    "originalName" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "path" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "StoredFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentFile" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "role" "TournamentFileRole" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TournamentFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TournamentResult" (
    "id" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "playerName" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TournamentResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Registration" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "dormTypeId" TEXT,
    "status" "RegistrationStatus" NOT NULL,
    "reservedUntil" TIMESTAMPTZ(3),
    "formSnapshot" JSONB NOT NULL,
    "feeRuleId" TEXT NOT NULL,
    "entryFeeToman" INTEGER NOT NULL,
    "dormFeeToman" INTEGER NOT NULL DEFAULT 0,
    "totalToman" INTEGER NOT NULL,
    "nationalIdConsent" BOOLEAN NOT NULL DEFAULT false,
    "paymentMethod" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Registration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organizer_userId_key" ON "Organizer"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Organizer_slug_key" ON "Organizer"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Organizer_logoFileId_key" ON "Organizer"("logoFileId");

-- CreateIndex
CREATE INDEX "Organizer_createdAt_idx" ON "Organizer"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Tournament_slug_key" ON "Tournament"("slug");

-- CreateIndex
CREATE INDEX "Tournament_startsAt_idx" ON "Tournament"("startsAt");

-- CreateIndex
CREATE INDEX "Tournament_mode_idx" ON "Tournament"("mode");

-- CreateIndex
CREATE INDEX "Tournament_timeControl_idx" ON "Tournament"("timeControl");

-- CreateIndex
CREATE INDEX "Tournament_cityId_idx" ON "Tournament"("cityId");

-- CreateIndex
CREATE INDEX "Tournament_status_idx" ON "Tournament"("status");

-- CreateIndex
CREATE INDEX "Tournament_organizerId_idx" ON "Tournament"("organizerId");

-- CreateIndex
CREATE INDEX "Tournament_status_startsAt_idx" ON "Tournament"("status", "startsAt");

-- CreateIndex
CREATE INDEX "Tournament_status_endsAt_idx" ON "Tournament"("status", "endsAt");

-- CreateIndex
CREATE INDEX "Tournament_status_mode_idx" ON "Tournament"("status", "mode");

-- CreateIndex
CREATE INDEX "Tournament_status_timeControl_idx" ON "Tournament"("status", "timeControl");

-- CreateIndex
CREATE INDEX "Tournament_cityId_status_idx" ON "Tournament"("cityId", "status");

-- CreateIndex
CREATE INDEX "Tournament_createdAt_idx" ON "Tournament"("createdAt");

-- CreateIndex
CREATE INDEX "TournamentSection_tournamentId_idx" ON "TournamentSection"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentSection_tournamentId_nameFa_key" ON "TournamentSection"("tournamentId", "nameFa");

-- CreateIndex
CREATE INDEX "FeeRule_sectionId_idx" ON "FeeRule"("sectionId");

-- CreateIndex
CREATE INDEX "FeeRule_sectionId_isDefault_idx" ON "FeeRule"("sectionId", "isDefault");

-- CreateIndex
CREATE UNIQUE INDEX "FeeRule_sectionId_priority_key" ON "FeeRule"("sectionId", "priority");

-- CreateIndex
CREATE INDEX "DormType_tournamentId_idx" ON "DormType"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "DormType_tournamentId_nameFa_key" ON "DormType"("tournamentId", "nameFa");

-- CreateIndex
CREATE UNIQUE INDEX "StoredFile_path_key" ON "StoredFile"("path");

-- CreateIndex
CREATE INDEX "StoredFile_kind_idx" ON "StoredFile"("kind");

-- CreateIndex
CREATE INDEX "StoredFile_createdAt_idx" ON "StoredFile"("createdAt");

-- CreateIndex
CREATE INDEX "TournamentFile_tournamentId_role_idx" ON "TournamentFile"("tournamentId", "role");

-- CreateIndex
CREATE INDEX "TournamentFile_fileId_idx" ON "TournamentFile"("fileId");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentFile_tournamentId_fileId_key" ON "TournamentFile"("tournamentId", "fileId");

-- CreateIndex
CREATE INDEX "TournamentResult_tournamentId_rank_idx" ON "TournamentResult"("tournamentId", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "TournamentResult_tournamentId_rank_key" ON "TournamentResult"("tournamentId", "rank");

-- CreateIndex
CREATE INDEX "Registration_userId_idx" ON "Registration"("userId");

-- CreateIndex
CREATE INDEX "Registration_tournamentId_idx" ON "Registration"("tournamentId");

-- CreateIndex
CREATE INDEX "Registration_userId_tournamentId_status_idx" ON "Registration"("userId", "tournamentId", "status");

-- CreateIndex
CREATE INDEX "Registration_sectionId_status_reservedUntil_idx" ON "Registration"("sectionId", "status", "reservedUntil");

-- CreateIndex
CREATE INDEX "Registration_dormTypeId_status_reservedUntil_idx" ON "Registration"("dormTypeId", "status", "reservedUntil");

-- CreateIndex
CREATE INDEX "Registration_feeRuleId_idx" ON "Registration"("feeRuleId");

-- CreateIndex
CREATE INDEX "Registration_status_idx" ON "Registration"("status");

-- CreateIndex
CREATE INDEX "Registration_createdAt_idx" ON "Registration"("createdAt");

-- AddForeignKey
ALTER TABLE "Organizer" ADD CONSTRAINT "Organizer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Organizer" ADD CONSTRAINT "Organizer_logoFileId_fkey" FOREIGN KEY ("logoFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "Organizer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentSection" ADD CONSTRAINT "TournamentSection_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeRule" ADD CONSTRAINT "FeeRule_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "TournamentSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DormType" ADD CONSTRAINT "DormType_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentFile" ADD CONSTRAINT "TournamentFile_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentFile" ADD CONSTRAINT "TournamentFile_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentResult" ADD CONSTRAINT "TournamentResult_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "TournamentSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_dormTypeId_fkey" FOREIGN KEY ("dormTypeId") REFERENCES "DormType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Registration" ADD CONSTRAINT "Registration_feeRuleId_fkey" FOREIGN KEY ("feeRuleId") REFERENCES "FeeRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
