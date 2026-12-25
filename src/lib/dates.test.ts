import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatRelative, resolveCalendar } from "./dates";

describe("Tehran calendar", () => {
  const leapDay = new Date("2025-03-20T20:29:59Z");
  const nowruz = new Date("2025-03-20T20:30:00Z");

  it("respects explicit calendar preferences and ignores invalid cookies", () => {
    expect(resolveCalendar("fa")).toBe("jalali");
    expect(resolveCalendar("en", "invalid")).toBe("gregorian");
    expect(resolveCalendar("fa", "gregorian")).toBe("gregorian");
    expect(resolveCalendar("en", "jalali")).toBe("jalali");
  });

  it("rolls over after the 30th day of Esfand in a Jalali leap year", () => {
    expect(formatDate(leapDay, "fa")).toBe("۳۰ اسفند ۱۴۰۳");
    expect(formatDate(nowruz, "fa")).toBe("۱ فروردین ۱۴۰۴");
    expect(formatDateTime(leapDay, "fa")).toContain("۲۳:۵۹");
  });

  it("keeps the language and digits when switching calendars", () => {
    expect(formatDate(nowruz, "en", "jalali")).toContain("Farvardin 1, 1404");
    expect(formatDate(nowruz, "fa", "gregorian")).toBe("۲۱ مارس ۲۰۲۵");
  });

  it("supports Gregorian February 29 and Tehran local time", () => {
    const date = new Date("2024-02-29T12:00:00Z");
    expect(formatDate(date, "en")).toBe("February 29, 2024");
    expect(formatDateTime(date, "en")).toContain("3:30");
  });

  it("uses Tehran midnight for relative days and the chosen calendar for distant dates", () => {
    expect(formatRelative(leapDay, "en", "jalali", nowruz)).toBe("yesterday");
    expect(formatRelative(nowruz, "fa", "jalali", leapDay)).toBe("فردا");
    expect(formatRelative(new Date("2025-03-20T22:30Z"), "fa", "jalali", nowruz)).toContain("۲ ساعت");
    expect(formatRelative(nowruz, "en", "jalali", new Date("2025-04-01Z"))).toContain("Farvardin");
  });
});
