import { describe, expect, it } from "vitest";
import {
  audienceLabels,
  registrationState,
  sectionAudienceLabels,
  type AudienceFlagFields,
} from "./audience";

const openFlags: AudienceFlagFields = {
  womenOnly: false,
  seniorsMinAge: null,
  maxAge: null,
  ratingMin: null,
  ratingMax: null,
};

describe("audience labels", () => {
  it("returns no chips for an open event", () => {
    expect(audienceLabels(openFlags, [openFlags])).toEqual([]);
    expect(sectionAudienceLabels(openFlags)).toEqual([]);
  });

  it("combines women, seniors, age group and rating limits across sections", () => {
    const sections: AudienceFlagFields[] = [
      { ...openFlags, womenOnly: true, ratingMin: 1000, ratingMax: 1600 },
      { ...openFlags, seniorsMinAge: 60 },
      { ...openFlags, maxAge: 12 },
      { ...openFlags, maxAge: 16, ratingMin: 1200 },
    ];
    expect(audienceLabels(openFlags, sections)).toEqual([
      { kind: "women" },
      { kind: "seniors", minAge: 60 },
      { kind: "ageGroup", maxAge: 16 },
      { kind: "rating", min: 1000, max: 1600 },
    ]);
  });

  it("uses tournament-level rating bounds when present", () => {
    const flags: AudienceFlagFields = { ...openFlags, ratingMin: 1800, ratingMax: 2000 };
    expect(audienceLabels(flags, [{ ...openFlags, ratingMin: 900 }])).toEqual([
      { kind: "rating", min: 1800, max: 2000 },
    ]);
  });
});

describe("registration window", () => {
  const window = {
    registrationOpensAt: new Date("2026-12-20T00:00:00.000Z"),
    registrationClosesAt: new Date("2026-12-30T00:00:00.000Z"),
  };

  it("reports not open, open and closed states at the boundaries", () => {
    expect(registrationState(window, new Date("2026-12-19T23:59:59.999Z"))).toBe("not_open");
    expect(registrationState(window, new Date("2026-12-20T00:00:00.000Z"))).toBe("open");
    expect(registrationState(window, new Date("2026-12-30T00:00:00.000Z"))).toBe("open");
    expect(registrationState(window, new Date("2026-12-30T00:00:00.001Z"))).toBe("closed");
  });
});
