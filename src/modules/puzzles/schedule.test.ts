import { describe, expect, it } from "vitest";
import {
  addPuzzleDuration,
  addTehranCalendarDays,
  computePuzzleImportWindows,
  countUpcomingPuzzles,
  countdownUntilForPuzzle,
  nextTehranMidnight,
  selectCurrentPuzzle,
  startOfTehranDay,
} from "./schedule";

function puzzle(
  id: string,
  activeFrom: string,
  activeUntil: string | null,
  sortOrder = 0,
) {
  return {
    id,
    activeFrom: new Date(activeFrom),
    activeUntil: activeUntil ? new Date(activeUntil) : null,
    sortOrder,
  };
}

describe("Tehran scheduling helpers", () => {
  it("finds Tehran midnight boundaries", () => {
    // 2026-12-29 15:30 Tehran == 12:00 UTC
    const afternoon = new Date("2026-12-29T12:00:00.000Z");
    expect(startOfTehranDay(afternoon).toISOString()).toBe("2026-12-28T20:30:00.000Z");
    expect(nextTehranMidnight(afternoon).toISOString()).toBe("2026-12-29T20:30:00.000Z");

    // Exactly at Tehran midnight: next midnight is the following day.
    const midnight = new Date("2026-12-29T20:30:00.000Z");
    expect(nextTehranMidnight(midnight).toISOString()).toBe("2026-12-30T20:30:00.000Z");
  });

  it("adds calendar days and hours correctly", () => {
    const start = new Date("2026-12-29T20:30:00.000Z");
    expect(addPuzzleDuration(start, 2, "DAYS").toISOString()).toBe("2026-12-31T20:30:00.000Z");
    expect(addPuzzleDuration(start, 6, "HOURS").toISOString()).toBe("2026-12-30T02:30:00.000Z");
    expect(addTehranCalendarDays(new Date("2026-12-29T10:15:00.000Z"), 1).toISOString()).toBe(
      "2026-12-30T10:15:00.000Z",
    );
  });

  it("computes consecutive import windows in file order", () => {
    const base = new Date("2026-12-29T20:30:00.000Z");
    const daily = computePuzzleImportWindows(3, base, 1, "DAYS");
    expect(daily.map((w) => [w.activeFrom.toISOString(), w.activeUntil.toISOString()])).toEqual([
      ["2026-12-29T20:30:00.000Z", "2026-12-30T20:30:00.000Z"],
      ["2026-12-30T20:30:00.000Z", "2026-12-31T20:30:00.000Z"],
      ["2026-12-31T20:30:00.000Z", "2027-01-01T20:30:00.000Z"],
    ]);

    const sixHours = computePuzzleImportWindows(2, base, 6, "HOURS");
    expect(sixHours.map((w) => [w.activeFrom.toISOString(), w.activeUntil.toISOString()])).toEqual([
      ["2026-12-29T20:30:00.000Z", "2026-12-30T02:30:00.000Z"],
      ["2026-12-30T02:30:00.000Z", "2026-12-30T08:30:00.000Z"],
    ]);
  });
});

describe("selectCurrentPuzzle", () => {
  const first = puzzle("first", "2026-12-29T20:30:00.000Z", "2026-12-30T20:30:00.000Z", 0);
  const second = puzzle("second", "2026-12-30T20:30:00.000Z", "2026-12-31T20:30:00.000Z", 1);
  const third = puzzle("third", "2026-12-31T20:30:00.000Z", "2027-01-01T20:30:00.000Z", 2);

  it("returns the first puzzle before the schedule starts", () => {
    const before = new Date("2026-12-29T12:00:00.000Z");
    expect(selectCurrentPuzzle([second, first, third], before)?.id).toBe("first");
  });

  it("returns the active puzzle between windows", () => {
    const duringSecond = new Date("2026-12-31T10:00:00.000Z");
    expect(selectCurrentPuzzle([first, second, third], duringSecond)?.id).toBe("second");
  });

  it("uses the latest activeFrom when custom windows overlap", () => {
    const longRunning = puzzle("long", "2026-12-28T20:30:00.000Z", null, 5);
    const overlapping = puzzle("newer", "2026-12-30T00:00:00.000Z", "2026-12-31T00:00:00.000Z", 0);
    const now = new Date("2026-12-30T12:00:00.000Z");
    expect(selectCurrentPuzzle([longRunning, overlapping], now)?.id).toBe("newer");
  });

  it("loops back to the first puzzle after the last window ends", () => {
    const after = new Date("2027-01-02T00:00:00.000Z");
    expect(selectCurrentPuzzle([second, third, first], after)?.id).toBe("first");
  });

  it("treats the end boundary as exclusive and supports open-ended puzzles", () => {
    const atEnd = new Date("2026-12-30T20:30:00.000Z");
    expect(selectCurrentPuzzle([first, second], atEnd)?.id).toBe("second");

    const openEnded = puzzle("open", "2026-12-29T20:30:00.000Z", null, 0);
    expect(selectCurrentPuzzle([openEnded], new Date("2030-01-01T00:00:00.000Z"))?.id).toBe("open");
  });

  it("returns null for an empty list", () => {
    expect(selectCurrentPuzzle([], new Date())).toBeNull();
  });
});

describe("upcoming count and countdown", () => {
  const puzzles = [
    puzzle("past", "2026-12-29T20:30:00.000Z", "2026-12-30T20:30:00.000Z"),
    puzzle("future1", "2026-12-31T20:30:00.000Z", "2027-01-01T20:30:00.000Z"),
    puzzle("future2", "2027-01-01T20:30:00.000Z", "2027-01-02T20:30:00.000Z"),
  ];

  it("counts only puzzles that start in the future", () => {
    expect(countUpcomingPuzzles(puzzles, new Date("2026-12-30T12:00:00.000Z"))).toBe(2);
    expect(countUpcomingPuzzles(puzzles, new Date("2026-12-29T20:30:00.000Z"))).toBe(2);
    expect(countUpcomingPuzzles([], new Date())).toBe(0);
  });

  it("returns only future activeUntil values as countdown targets", () => {
    const now = new Date("2026-12-30T12:00:00.000Z");
    expect(countdownUntilForPuzzle(puzzles[0]!, now)?.toISOString()).toBe("2026-12-30T20:30:00.000Z");
    expect(countdownUntilForPuzzle(puzzles[0]!, new Date("2026-12-31T00:00:00.000Z"))).toBeNull();
    expect(countdownUntilForPuzzle({ activeUntil: null }, now)).toBeNull();
  });
});
