import { describe, expect, it } from "vitest";
import { featuredItemInputSchema, featuredReorderSchema } from "./schemas";

const validInput = {
  tournamentId: "tournament-1",
  kind: "FEATURED",
  startsAt: "2026-12-29T08:00:00.000Z",
  endsAt: "2026-12-30T08:00:00.000Z",
};

describe("featured item input schema", () => {
  it("accepts a valid window and defaults the kind", () => {
    const parsed = featuredItemInputSchema.safeParse({ ...validInput, kind: undefined });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.kind).toBe("FEATURED");
  });

  it("rejects an end time that is not after the start time", () => {
    const equal = featuredItemInputSchema.safeParse({ ...validInput, endsAt: validInput.startsAt });
    expect(equal.success).toBe(false);
    const reversed = featuredItemInputSchema.safeParse({
      ...validInput,
      startsAt: "2026-12-31T08:00:00.000Z",
    });
    expect(reversed.success).toBe(false);
    if (!reversed.success) {
      expect(reversed.error.issues.some((issue) => issue.message === "windowOutOfOrder")).toBe(true);
    }
  });

  it("rejects unknown kinds and invalid dates", () => {
    expect(featuredItemInputSchema.safeParse({ ...validInput, kind: "OTHER" }).success).toBe(false);
    expect(featuredItemInputSchema.safeParse({ ...validInput, startsAt: "not-a-date" }).success).toBe(false);
    expect(featuredItemInputSchema.safeParse({ ...validInput, tournamentId: "  " }).success).toBe(false);
  });
});

describe("featured reorder schema", () => {
  it("accepts unique ids and rejects duplicates or empty lists", () => {
    expect(featuredReorderSchema.safeParse({ ids: ["a", "b"] }).success).toBe(true);
    expect(featuredReorderSchema.safeParse({ ids: ["a", "a"] }).success).toBe(false);
    expect(featuredReorderSchema.safeParse({ ids: [] }).success).toBe(false);
  });
});
