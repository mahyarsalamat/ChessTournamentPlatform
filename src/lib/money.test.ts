import { describe, expect, it } from "vitest";
import { formatRial, formatToman, rialToToman, tomanToRial } from "./money";

describe("integer money", () => {
  it.each([0, 1, 500_000, -500, 900_719_925_474_099])("round trips %i Toman", (amount) => {
    expect(rialToToman(tomanToRial(amount))).toBe(amount);
  });

  it("converts ten Rial per Toman and rejects rounding or overflow", () => {
    expect(tomanToRial(123)).toBe(1230);
    expect(() => rialToToman(101)).toThrow(RangeError);
    expect(() => tomanToRial(1.5)).toThrow(RangeError);
    expect(() => tomanToRial(Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
    expect(() => formatToman(NaN, "fa")).toThrow(RangeError);
  });

  it("formats localized amounts without converting them", () => {
    expect(formatToman(500_000, "fa")).toBe("۵۰۰٬۰۰۰ تومان");
    expect(formatToman(500_000, "en")).toBe("500,000 Toman");
    expect(formatRial(600, "fa")).toBe("۶۰۰ ریال");
    expect(formatRial(600, "en")).toBe("600 Rial");
  });
});
