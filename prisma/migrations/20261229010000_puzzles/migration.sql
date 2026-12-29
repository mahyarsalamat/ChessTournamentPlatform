-- CreateEnum
CREATE TYPE "PuzzleDurationUnit" AS ENUM ('HOURS', 'DAYS');

-- CreateTable
CREATE TABLE "Puzzle" (
    "id" TEXT NOT NULL,
    "title" TEXT,
    "startFen" TEXT NOT NULL,
    "solutionMoves" TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "activeFrom" TIMESTAMPTZ(3) NOT NULL,
    "activeUntil" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Puzzle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzleAttempt" (
    "id" TEXT NOT NULL,
    "puzzleId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "userId" TEXT,
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "mistakes" INTEGER NOT NULL DEFAULT 0,
    "hints" INTEGER NOT NULL DEFAULT 0,
    "hintStep" INTEGER,
    "solvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PuzzleAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PuzzleSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "defaultDurationValue" INTEGER NOT NULL DEFAULT 1,
    "defaultDurationUnit" "PuzzleDurationUnit" NOT NULL DEFAULT 'DAYS',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PuzzleSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Puzzle_activeFrom_activeUntil_idx" ON "Puzzle"("activeFrom", "activeUntil");

-- CreateIndex
CREATE INDEX "Puzzle_sortOrder_idx" ON "Puzzle"("sortOrder");

-- CreateIndex
CREATE INDEX "Puzzle_createdAt_idx" ON "Puzzle"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PuzzleAttempt_puzzleId_visitorId_key" ON "PuzzleAttempt"("puzzleId", "visitorId");

-- CreateIndex
CREATE INDEX "PuzzleAttempt_puzzleId_solvedAt_idx" ON "PuzzleAttempt"("puzzleId", "solvedAt");

-- CreateIndex
CREATE INDEX "PuzzleAttempt_visitorId_idx" ON "PuzzleAttempt"("visitorId");

-- CreateIndex
CREATE INDEX "PuzzleAttempt_userId_idx" ON "PuzzleAttempt"("userId");

-- CreateIndex
CREATE INDEX "PuzzleAttempt_createdAt_idx" ON "PuzzleAttempt"("createdAt");

-- AddForeignKey
ALTER TABLE "PuzzleAttempt" ADD CONSTRAINT "PuzzleAttempt_puzzleId_fkey" FOREIGN KEY ("puzzleId") REFERENCES "Puzzle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PuzzleAttempt" ADD CONSTRAINT "PuzzleAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
