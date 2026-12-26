import { describe, expect, it } from "vitest";
import { addIsoDays, tehranLocalToUtc, utcToTehranLocal } from "./tehran-time";

describe("Tehran local time conversion", () => {
  it("converts Tehran wall clock to UTC (+03:30)", () => {
    const utc = tehranLocalToUtc("2026-03-21", "09:30");
    expect(utc?.toISOString()).toBe("2026-03-21T06:00:00.000Z");
  });

  it("round-trips UTC instants through Tehran local parts", () => {
    const instant = new Date("2026-12-26T20:15:00.000Z");
    const local = utcToTehranLocal(instant);
    expect(local).toEqual({ date: "2026-12-26", time: "23:45" });
    expect(tehranLocalToUtc(local.date, local.time)?.getTime()).toBe(instant.getTime());
  });

  it("rejects impossible dates and times", () => {
    expect(tehranLocalToUtc("2026-02-31", "09:00")).toBeNull();
    expect(tehranLocalToUtc("2026-03-01", "24:00")).toBeNull();
    expect(tehranLocalToUtc("not-a-date", "09:00")).toBeNull();
  });

  it("adds days to ISO dates", () => {
    expect(addIsoDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addIsoDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
