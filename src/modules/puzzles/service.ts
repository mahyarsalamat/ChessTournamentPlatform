import { prisma } from "@/lib/db";
import { assertAdmin, PanelError, type PanelActor } from "@/modules/panel/errors";
import { writeAuditInTx } from "@/modules/wallet/service";
import { parsePuzzlePgn, type PuzzleRejection } from "./pgn";
import {
  addPuzzleDuration,
  computePuzzleImportWindows,
  countUpcomingPuzzles,
  countdownUntilForPuzzle,
  nextTehranMidnight,
  PUZZLE_UPCOMING_WARNING_THRESHOLD,
  selectCurrentPuzzle,
  type PuzzleDurationUnitValue,
} from "./schedule";
import {
  checkPuzzleMove,
  computePuzzleHint,
  initialAttemptState,
  puzzleViewState,
  type AttemptState,
  type BoardColor,
} from "./solver";
import type { PuzzleScheduleInput } from "./schemas";

const solutionSelect = {
  id: true,
  title: true,
  startFen: true,
  solutionMoves: true,
  sortOrder: true,
  activeFrom: true,
  activeUntil: true,
} as const;

const attemptSelect = {
  id: true,
  currentStep: true,
  mistakes: true,
  hints: true,
  hintStep: true,
  solvedAt: true,
} as const;

type PuzzleRecord = {
  id: string;
  title: string | null;
  startFen: string;
  solutionMoves: string[];
  sortOrder: number;
  activeFrom: Date;
  activeUntil: Date | null;
};

type AttemptRecord = {
  currentStep: number;
  mistakes: number;
  hints: number;
  hintStep: number | null;
  solvedAt: Date | null;
};

function toAttemptState(record: AttemptRecord): AttemptState {
  return {
    currentStep: record.currentStep,
    mistakes: record.mistakes,
    hints: record.hints,
    hintStep: record.hintStep,
    solvedAt: record.solvedAt,
  };
}

/** Safe public state of a puzzle attempt; never contains the solution moves. */
export type PublicPuzzleState = {
  id: string;
  title: string | null;
  /** Current board position after the moves already solved. */
  fen: string;
  playerColor: BoardColor;
  sideToMove: BoardColor;
  solved: boolean;
  mistakes: number;
  hints: number;
  hintFrom: string | null;
  solvedCount: number;
  countdownUntil: string | null;
  activeFrom: string;
  activeUntil: string | null;
};

export type PuzzleSettingsData = {
  defaultDurationValue: number;
  defaultDurationUnit: PuzzleDurationUnitValue;
};

/** Lazily creates the singleton settings row with its schema defaults. */
export async function getPuzzleSettings(): Promise<PuzzleSettingsData> {
  const settings = await prisma.puzzleSettings.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {},
    select: { defaultDurationValue: true, defaultDurationUnit: true },
  });
  return {
    defaultDurationValue: settings.defaultDurationValue,
    defaultDurationUnit: settings.defaultDurationUnit,
  };
}

async function solvedCountFor(puzzleId: string): Promise<number> {
  return prisma.puzzleAttempt.count({ where: { puzzleId, solvedAt: { not: null } } });
}

async function buildPublicState(
  puzzle: PuzzleRecord,
  visitorId: string | null,
  now: Date,
): Promise<PublicPuzzleState> {
  const existing = visitorId
    ? await prisma.puzzleAttempt.findUnique({
        where: { puzzleId_visitorId: { puzzleId: puzzle.id, visitorId } },
        select: attemptSelect,
      })
    : null;
  const attempt = existing ? toAttemptState(existing) : initialAttemptState();
  const view = puzzleViewState(puzzle, attempt);
  const solvedCount = await solvedCountFor(puzzle.id);
  const countdownUntil = countdownUntilForPuzzle(puzzle, now);
  return {
    id: puzzle.id,
    title: puzzle.title,
    fen: view.fen,
    playerColor: view.playerColor,
    sideToMove: view.sideToMove,
    solved: view.solved,
    mistakes: attempt.mistakes,
    hints: attempt.hints,
    hintFrom: view.hintFrom,
    solvedCount,
    countdownUntil: countdownUntil ? countdownUntil.toISOString() : null,
    activeFrom: puzzle.activeFrom.toISOString(),
    activeUntil: puzzle.activeUntil ? puzzle.activeUntil.toISOString() : null,
  };
}

/** Current puzzle (scheduling computed on read) plus the visitor's safe state. */
export async function getHomePuzzleState(
  visitorId: string | null,
  now: Date = new Date(),
): Promise<PublicPuzzleState | null> {
  const puzzles = await prisma.puzzle.findMany({
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: solutionSelect,
  });
  const current = selectCurrentPuzzle(puzzles, now);
  if (!current) return null;
  return buildPublicState(current, visitorId, now);
}

/** Any existing puzzle by id, for the admin preview page. */
export async function getAdminPuzzlePreview(
  actor: PanelActor,
  id: string,
  visitorId: string | null,
  now: Date = new Date(),
): Promise<PublicPuzzleState | null> {
  assertAdmin(actor);
  const puzzle = await prisma.puzzle.findUnique({ where: { id }, select: solutionSelect });
  if (!puzzle) return null;
  return buildPublicState(puzzle, visitorId, now);
}

export type SubmitPuzzleMoveResult =
  | { status: "notFound" }
  | { status: "illegalMove" }
  | { status: "alreadySolved" }
  | {
      status: "wrong";
      correct: false;
      solved: false;
      mistakes: number;
      hints: number;
      hintFrom: string | null;
      fen: string;
      sideToMove: BoardColor;
      solvedCount: number;
    }
  | {
      status: "correct";
      correct: true;
      solved: boolean;
      opponentReply: string | null;
      mistakes: number;
      hints: number;
      hintFrom: string | null;
      fen: string;
      sideToMove: BoardColor;
      solvedCount: number;
    };

export async function submitPuzzleMove(input: {
  puzzleId: string;
  visitorId: string;
  userId: string | null;
  move: string;
  now?: Date;
}): Promise<SubmitPuzzleMoveResult> {
  const now = input.now ?? new Date();
  return prisma.$transaction(async (tx) => {
    const puzzle = await tx.puzzle.findUnique({ where: { id: input.puzzleId }, select: solutionSelect });
    if (!puzzle) return { status: "notFound" } as const;

    const existing = await tx.puzzleAttempt.findUnique({
      where: { puzzleId_visitorId: { puzzleId: puzzle.id, visitorId: input.visitorId } },
      select: { ...attemptSelect, userId: true },
    });
    const attempt = existing ? toAttemptState(existing) : initialAttemptState();
    const outcome = checkPuzzleMove(puzzle, attempt, input.move, now);

    if (outcome.status === "illegalMove") return { status: "illegalMove" } as const;
    if (outcome.status === "alreadySolved") return { status: "alreadySolved" } as const;

    const data = {
      currentStep: outcome.attempt.currentStep,
      mistakes: outcome.attempt.mistakes,
      hints: outcome.attempt.hints,
      hintStep: outcome.attempt.hintStep,
      solvedAt: outcome.attempt.solvedAt,
      ...(input.userId ? { userId: input.userId } : {}),
    };
    const saved = existing
      ? await tx.puzzleAttempt.update({ where: { id: existing.id }, data, select: attemptSelect })
      : await tx.puzzleAttempt.create({
          data: { puzzleId: puzzle.id, visitorId: input.visitorId, ...data },
          select: attemptSelect,
        });
    const solvedCount = await tx.puzzleAttempt.count({
      where: { puzzleId: puzzle.id, solvedAt: { not: null } },
    });

    if (outcome.status === "wrong") {
      return {
        status: "wrong",
        correct: false,
        solved: false,
        mistakes: saved.mistakes,
        hints: saved.hints,
        hintFrom: outcome.hintFrom,
        fen: outcome.fen,
        sideToMove: outcome.sideToMove,
        solvedCount,
      } as const;
    }
    return {
      status: "correct",
      correct: true,
      solved: outcome.solved,
      opponentReply: outcome.opponentReply,
      mistakes: saved.mistakes,
      hints: saved.hints,
      hintFrom: outcome.hintFrom,
      fen: outcome.fen,
      sideToMove: outcome.sideToMove,
      solvedCount,
    } as const;
  });
}

export type SubmitPuzzleHintResult =
  | { status: "notFound" }
  | { status: "alreadySolved" }
  | {
      status: "hint";
      from: string | null;
      hints: number;
      mistakes: number;
      hintFrom: string | null;
      fen: string;
      sideToMove: BoardColor;
      solvedCount: number;
    };

export async function submitPuzzleHint(input: {
  puzzleId: string;
  visitorId: string;
  userId: string | null;
  now?: Date;
}): Promise<SubmitPuzzleHintResult> {
  return prisma.$transaction(async (tx) => {
    const puzzle = await tx.puzzle.findUnique({ where: { id: input.puzzleId }, select: solutionSelect });
    if (!puzzle) return { status: "notFound" } as const;

    const existing = await tx.puzzleAttempt.findUnique({
      where: { puzzleId_visitorId: { puzzleId: puzzle.id, visitorId: input.visitorId } },
      select: { ...attemptSelect, userId: true },
    });
    const attempt = existing ? toAttemptState(existing) : initialAttemptState();
    const outcome = computePuzzleHint(puzzle, attempt);
    if (outcome.status === "alreadySolved") return { status: "alreadySolved" } as const;

    const data = {
      currentStep: outcome.attempt.currentStep,
      mistakes: outcome.attempt.mistakes,
      hints: outcome.attempt.hints,
      hintStep: outcome.attempt.hintStep,
      solvedAt: outcome.attempt.solvedAt,
      ...(input.userId ? { userId: input.userId } : {}),
    };
    const saved = existing
      ? await tx.puzzleAttempt.update({ where: { id: existing.id }, data, select: attemptSelect })
      : await tx.puzzleAttempt.create({
          data: { puzzleId: puzzle.id, visitorId: input.visitorId, ...data },
          select: attemptSelect,
        });
    const state = toAttemptState(saved);
    const view = puzzleViewState(puzzle, state);
    const solvedCount = await tx.puzzleAttempt.count({
      where: { puzzleId: puzzle.id, solvedAt: { not: null } },
    });
    return {
      status: "hint",
      from: outcome.from,
      hints: state.hints,
      mistakes: state.mistakes,
      hintFrom: view.hintFrom,
      fen: view.fen,
      sideToMove: view.sideToMove,
      solvedCount,
    } as const;
  });
}

export type PuzzleImportAccepted = {
  gameNumber: number;
  title: string | null;
  moves: number;
};

export type PuzzleImportResult = {
  totalGames: number;
  acceptedCount: number;
  rejectedCount: number;
  accepted: PuzzleImportAccepted[];
  rejected: PuzzleRejection[];
  startsAt: string | null;
  duration: { value: number; unit: PuzzleDurationUnitValue } | null;
};

/**
 * Parses a PGN batch, stores only the accepted puzzles and schedules them on
 * consecutive slots starting at the next 00:00 Asia/Tehran in file order.
 */
export async function importPuzzlesFromPgn(
  actor: PanelActor,
  text: string,
  now: Date = new Date(),
): Promise<PuzzleImportResult> {
  assertAdmin(actor);
  const report = parsePuzzlePgn(text);
  if (report.totalGames === 0) {
    throw new PanelError("validation", [{ path: "file", code: "noGames" }]);
  }
  const rejectedCount = report.rejected.length;
  if (report.accepted.length === 0) {
    return {
      totalGames: report.totalGames,
      acceptedCount: 0,
      rejectedCount,
      accepted: [],
      rejected: report.rejected,
      startsAt: null,
      duration: null,
    };
  }

  const settings = await getPuzzleSettings();
  const baseStart = nextTehranMidnight(now);
  const windows = computePuzzleImportWindows(
    report.accepted.length,
    baseStart,
    settings.defaultDurationValue,
    settings.defaultDurationUnit,
  );

  await prisma.$transaction(async (tx) => {
    const last = await tx.puzzle.aggregate({ _max: { sortOrder: true } });
    const baseSortOrder = (last._max.sortOrder ?? -1) + 1;
    await tx.puzzle.createMany({
      data: report.accepted.map((puzzle, index) => ({
        title: puzzle.title,
        startFen: puzzle.startFen,
        solutionMoves: puzzle.solutionMoves,
        sortOrder: baseSortOrder + index,
        activeFrom: windows[index]!.activeFrom,
        activeUntil: windows[index]!.activeUntil,
      })),
    });
    await writeAuditInTx(tx, actor?.id ?? null, "PUZZLES_IMPORTED", "Puzzle", "import", {
      totalGames: report.totalGames,
      acceptedCount: report.accepted.length,
      rejectedCount,
      defaultDurationValue: settings.defaultDurationValue,
      defaultDurationUnit: settings.defaultDurationUnit,
      startsAt: baseStart.toISOString(),
    });
  });

  return {
    totalGames: report.totalGames,
    acceptedCount: report.accepted.length,
    rejectedCount,
    accepted: report.accepted.map((puzzle) => ({
      gameNumber: puzzle.gameNumber,
      title: puzzle.title,
      moves: puzzle.solutionMoves.length,
    })),
    rejected: report.rejected,
    startsAt: windows[0]?.activeFrom.toISOString() ?? null,
    duration: { value: settings.defaultDurationValue, unit: settings.defaultDurationUnit },
  };
}

export type AdminPuzzleStatus = "active" | "upcoming" | "ended";

export type AdminPuzzleItem = {
  id: string;
  title: string | null;
  moveCount: number;
  sortOrder: number;
  activeFrom: Date;
  activeUntil: Date | null;
  status: AdminPuzzleStatus;
  solvedCount: number;
};

function adminStatusFor(puzzle: Pick<PuzzleRecord, "activeFrom" | "activeUntil">, now: Date): AdminPuzzleStatus {
  if (puzzle.activeFrom.getTime() > now.getTime()) return "upcoming";
  if (puzzle.activeUntil && puzzle.activeUntil.getTime() <= now.getTime()) return "ended";
  return "active";
}

export async function listAdminPuzzles(actor: PanelActor, now: Date = new Date()) {
  assertAdmin(actor);
  const [puzzles, settings, solvedGroups] = await Promise.all([
    prisma.puzzle.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: solutionSelect,
    }),
    getPuzzleSettings(),
    prisma.puzzleAttempt.groupBy({
      by: ["puzzleId"],
      where: { solvedAt: { not: null } },
      _count: { _all: true },
    }),
  ]);
  const solvedByPuzzle = new Map(solvedGroups.map((group) => [group.puzzleId, group._count._all]));
  const current = selectCurrentPuzzle(puzzles, now);
  const upcomingCount = countUpcomingPuzzles(puzzles, now);
  const items: AdminPuzzleItem[] = puzzles.map((puzzle) => ({
    id: puzzle.id,
    title: puzzle.title,
    moveCount: puzzle.solutionMoves.length,
    sortOrder: puzzle.sortOrder,
    activeFrom: puzzle.activeFrom,
    activeUntil: puzzle.activeUntil,
    status: adminStatusFor(puzzle, now),
    solvedCount: solvedByPuzzle.get(puzzle.id) ?? 0,
  }));
  return {
    items,
    currentId: current?.id ?? null,
    upcomingCount,
    upcomingWarning: upcomingCount < PUZZLE_UPCOMING_WARNING_THRESHOLD,
    upcomingThreshold: PUZZLE_UPCOMING_WARNING_THRESHOLD,
    settings,
  };
}

export async function updatePuzzleSchedule(
  actor: PanelActor,
  id: string,
  input: PuzzleScheduleInput,
) {
  assertAdmin(actor);
  const activeFrom = new Date(input.activeFrom);
  if (Number.isNaN(activeFrom.getTime())) {
    throw new PanelError("validation", [{ path: "activeFrom", code: "invalidDateTime" }]);
  }
  const activeUntil = addPuzzleDuration(activeFrom, input.durationValue, input.durationUnit);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.puzzle.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new PanelError("notFound");
    const puzzle = await tx.puzzle.update({
      where: { id },
      data: { activeFrom, activeUntil },
      select: { id: true, title: true, activeFrom: true, activeUntil: true, sortOrder: true },
    });
    await writeAuditInTx(tx, actor?.id ?? null, "PUZZLE_UPDATED", "Puzzle", id, {
      activeFrom: activeFrom.toISOString(),
      activeUntil: activeUntil.toISOString(),
      durationValue: input.durationValue,
      durationUnit: input.durationUnit,
    });
    return puzzle;
  });
}

export async function deletePuzzle(actor: PanelActor, id: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.puzzle.findUnique({ where: { id }, select: { id: true, title: true } });
    if (!existing) throw new PanelError("notFound");
    await tx.puzzle.delete({ where: { id } });
    await writeAuditInTx(tx, actor?.id ?? null, "PUZZLE_DELETED", "Puzzle", id, {
      title: existing.title,
    });
    return { id };
  });
}

export async function reorderPuzzles(actor: PanelActor, ids: string[]) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.puzzle.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    const existingIds = new Set(existing.map((puzzle) => puzzle.id));
    if (ids.some((id) => !existingIds.has(id))) throw new PanelError("notFound");
    const ordered = [...ids, ...existing.map((puzzle) => puzzle.id).filter((id) => !ids.includes(id))];
    for (const [index, id] of ordered.entries()) {
      await tx.puzzle.update({ where: { id }, data: { sortOrder: index } });
    }
    await writeAuditInTx(tx, actor?.id ?? null, "PUZZLES_REORDERED", "Puzzle", "order", { ids: ordered });
    return { ids: ordered };
  });
}
