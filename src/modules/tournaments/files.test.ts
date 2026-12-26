import { describe, expect, it } from "vitest";
import type { TournamentFileRole } from "@prisma/client";
import { sortTournamentFiles } from "./files";

describe("tournament file ordering", () => {
  it("orders regulations, schedule, prizes, poster, then other", () => {
    const files: Array<{ id: string; role: TournamentFileRole; createdAt: Date }> = [
      { id: "5", role: "OTHER", createdAt: new Date("2026-01-05T00:00:00Z") },
      { id: "4", role: "POSTER", createdAt: new Date("2026-01-04T00:00:00Z") },
      { id: "3", role: "PRIZES", createdAt: new Date("2026-01-03T00:00:00Z") },
      { id: "2", role: "SCHEDULE", createdAt: new Date("2026-01-02T00:00:00Z") },
      { id: "1", role: "REGULATIONS", createdAt: new Date("2026-01-01T00:00:00Z") },
    ];
    expect(sortTournamentFiles(files).map((file) => file.role)).toEqual([
      "REGULATIONS",
      "SCHEDULE",
      "PRIZES",
      "POSTER",
      "OTHER",
    ]);
  });
});
