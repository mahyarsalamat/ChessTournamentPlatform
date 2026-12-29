/**
 * Puzzle scheduling helpers (self-contained so the seed script can import
 * them with Node's type stripping).
 *
 * Days switch at 00:00 Asia/Tehran. Tehran wall-clock time is derived with
 * Intl so historical/future offset changes are handled without hard-coding
 * +03:30.
 */

export const PUZZLE_TIME_ZONE = "Asia/Tehran";
export const PUZZLE_DURATION_UNITS = ["HOURS", "DAYS"] as const;
export type PuzzleDurationUnitValue = (typeof PUZZLE_DURATION_UNITS)[number];

/** Admin warning threshold: fewer than this many future puzzles left. */
export const PUZZLE_UPCOMING_WARNING_THRESHOLD = 3;

type WallParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const tehranPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PUZZLE_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function tehranWallParts(instant: Date): WallParts {
  const parts = Object.fromEntries(
    tehranPartsFormatter.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** Converts a Tehran wall-clock time to the UTC instant that shows it. */
function tehranWallToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): Date {
  const desiredAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = desiredAsUtc;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = tehranWallParts(new Date(guess));
    const shownAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const diff = desiredAsUtc - shownAsUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

/** The 00:00 Asia/Tehran instant of the Tehran calendar day containing `instant`. */
export function startOfTehranDay(instant: Date): Date {
  const parts = tehranWallParts(instant);
  return tehranWallToUtc(parts.year, parts.month, parts.day, 0, 0, 0);
}

/** The first 00:00 Asia/Tehran strictly after `now`. */
export function nextTehranMidnight(now: Date): Date {
  const parts = tehranWallParts(now);
  const nextCalendarDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  return tehranWallToUtc(
    nextCalendarDate.getUTCFullYear(),
    nextCalendarDate.getUTCMonth() + 1,
    nextCalendarDate.getUTCDate(),
    0,
    0,
    0,
  );
}

/** Adds whole Tehran calendar days while preserving the Tehran wall-clock time. */
export function addTehranCalendarDays(instant: Date, days: number): Date {
  const parts = tehranWallParts(instant);
  const targetDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  const base = tehranWallToUtc(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth() + 1,
    targetDate.getUTCDate(),
    parts.hour,
    parts.minute,
    parts.second,
  );
  const millis = instant.getUTCMilliseconds();
  return millis === 0 ? base : new Date(base.getTime() + millis);
}

/** Adds a puzzle duration (`HOURS` as elapsed hours, `DAYS` as Tehran calendar days). */
export function addPuzzleDuration(
  start: Date,
  value: number,
  unit: PuzzleDurationUnitValue,
): Date {
  if (unit === "HOURS") return new Date(start.getTime() + value * 3_600_000);
  return addTehranCalendarDays(start, value);
}

export type SchedulablePuzzle = {
  id: string;
  activeFrom: Date;
  activeUntil: Date | null;
  sortOrder: number;
};

function bySortOrderThenId(left: SchedulablePuzzle, right: SchedulablePuzzle): number {
  return left.sortOrder - right.sortOrder || left.id.localeCompare(right.id);
}

function isPuzzleActiveAt(puzzle: SchedulablePuzzle, now: Date): boolean {
  if (puzzle.activeFrom.getTime() > now.getTime()) return false;
  return puzzle.activeUntil === null || puzzle.activeUntil.getTime() > now.getTime();
}

/**
 * The current puzzle: the latest-started active puzzle (activeFrom <= now and
 * activeUntil unset or not passed), breaking ties by sortOrder then id. When
 * no puzzle is active (before the first schedule or after the last window has
 * ended) it loops back to the first puzzle in sortOrder order.
 */
export function selectCurrentPuzzle<T extends SchedulablePuzzle>(
  puzzles: readonly T[],
  now: Date,
): T | null {
  if (puzzles.length === 0) return null;
  const active = puzzles.filter((puzzle) => isPuzzleActiveAt(puzzle, now));
  if (active.length === 0) {
    return [...puzzles].sort(bySortOrderThenId)[0] ?? null;
  }
  return (
    [...active].sort((left, right) => {
      const byStart = right.activeFrom.getTime() - left.activeFrom.getTime();
      return byStart !== 0 ? byStart : bySortOrderThenId(left, right);
    })[0] ?? null
  );
}

/** Counts scheduled puzzles that have not started yet (activeFrom > now). */
export function countUpcomingPuzzles(
  puzzles: readonly Pick<SchedulablePuzzle, "activeFrom">[],
  now: Date,
): number {
  return puzzles.filter((puzzle) => puzzle.activeFrom.getTime() > now.getTime()).length;
}

/** The countdown target for the current puzzle: its future activeUntil, if any. */
export function countdownUntilForPuzzle(
  puzzle: Pick<SchedulablePuzzle, "activeUntil">,
  now: Date,
): Date | null {
  if (!puzzle.activeUntil) return null;
  return puzzle.activeUntil.getTime() > now.getTime() ? puzzle.activeUntil : null;
}

export type PuzzleScheduleWindow = {
  activeFrom: Date;
  activeUntil: Date;
};

/**
 * Batch-import windows: consecutive slots of `durationValue`/`durationUnit`
 * starting at `baseStart` (the next 00:00 Asia/Tehran) in file order.
 */
export function computePuzzleImportWindows(
  count: number,
  baseStart: Date,
  durationValue: number,
  durationUnit: PuzzleDurationUnitValue,
): PuzzleScheduleWindow[] {
  const windows: PuzzleScheduleWindow[] = [];
  for (let index = 0; index < count; index += 1) {
    const activeFrom = addPuzzleDuration(baseStart, durationValue * index, durationUnit);
    const activeUntil = addPuzzleDuration(activeFrom, durationValue, durationUnit);
    windows.push({ activeFrom, activeUntil });
  }
  return windows;
}
