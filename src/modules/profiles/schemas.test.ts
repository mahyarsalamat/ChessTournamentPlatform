import { describe, expect, it } from "vitest";
import { isValidBirthDate } from "./schemas";
import { calculateAge } from "@/lib/age";

describe("isValidBirthDate", () => {
  const now = new Date("2026-12-26T12:00:00.000Z");

  it("accepts real past dates", () => {
    expect(isValidBirthDate("1996-05-14", now)).toBe(true);
    expect(isValidBirthDate("2024-02-29", now)).toBe(true);
    expect(isValidBirthDate("2026-12-26", now)).toBe(true);
  });

  it("rejects future dates according to the Tehran calendar day", () => {
    expect(isValidBirthDate("2026-12-27", now)).toBe(false);
    // At 21:00 UTC it is already the next day in Tehran.
    expect(isValidBirthDate("2026-12-27", new Date("2026-12-26T21:00:00.000Z"))).toBe(true);
  });

  it("rejects malformed, impossible and out-of-range dates", () => {
    for (const value of ["", "1996-5-14", "2023-02-29", "1996-13-01", "1996-04-31", "1899-12-31", "not-a-date"]) {
      expect(isValidBirthDate(value, now)).toBe(false);
    }
  });
});

describe("calculateAge", () => {
  it("computes full years and handles birthdays", () => {
    expect(calculateAge("1996-05-14", "2026-05-13")).toBe(29);
    expect(calculateAge("1996-05-14", "2026-05-14")).toBe(30);
    expect(calculateAge(null, "2026-05-14")).toBeNull();
    expect(calculateAge("2027-01-01", "2026-05-14")).toBeNull();
  });
});
