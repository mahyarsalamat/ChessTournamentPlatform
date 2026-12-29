import { describe, expect, it } from "vitest";
import { puzzleMoveInputSchema, puzzleReorderSchema, puzzleScheduleInputSchema } from "./schemas";

describe("puzzleMoveInputSchema", () => {
  it("accepts and normalizes UCI moves", () => {
    expect(puzzleMoveInputSchema.parse({ move: " E2E4 " }).move).toBe("e2e4");
    expect(puzzleMoveInputSchema.parse({ move: "e7e8Q" }).move).toBe("e7e8q");
  });

  it("rejects malformed moves with invalidMove", () => {
    for (const move of ["", "e2", "e2e9", "e2e4k", "hello"]) {
      const result = puzzleMoveInputSchema.safeParse({ move });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toMatch(/invalidMove|required/);
      }
    }
  });
});

describe("puzzleScheduleInputSchema", () => {
  const valid = { activeFrom: "2026-12-30T20:30:00.000Z", durationValue: 2, durationUnit: "DAYS" };

  it("accepts a valid schedule", () => {
    expect(puzzleScheduleInputSchema.parse(valid)).toEqual(valid);
    expect(puzzleScheduleInputSchema.parse({ ...valid, durationUnit: "HOURS" }).durationUnit).toBe("HOURS");
  });

  it("rejects invalid dates and durations", () => {
    expect(puzzleScheduleInputSchema.safeParse({ ...valid, activeFrom: "nope" }).success).toBe(false);
    expect(puzzleScheduleInputSchema.safeParse({ ...valid, durationValue: 0 }).success).toBe(false);
    expect(puzzleScheduleInputSchema.safeParse({ ...valid, durationValue: 1.5 }).success).toBe(false);
    expect(puzzleScheduleInputSchema.safeParse({ ...valid, durationValue: 9000 }).success).toBe(false);
    expect(puzzleScheduleInputSchema.safeParse({ ...valid, durationUnit: "WEEKS" }).success).toBe(false);
  });
});

describe("puzzleReorderSchema", () => {
  it("accepts unique ids and rejects duplicates or empty lists", () => {
    expect(puzzleReorderSchema.parse({ ids: ["a", "b"] }).ids).toEqual(["a", "b"]);
    expect(puzzleReorderSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(puzzleReorderSchema.safeParse({ ids: ["a", "a"] }).success).toBe(false);
    const dup = puzzleReorderSchema.safeParse({ ids: ["a", "a"] });
    if (!dup.success) expect(dup.error.issues[0]?.message).toBe("duplicateItems");
  });
});
