import { describe, expect, it } from "vitest";
import { parseTopup, validTopup } from "./calc";

describe("demo wallet top-ups", () => {
  it("accepts whole Toman at both limits and localized digits", () => {
    expect(parseTopup(" ۱۰۰۰۰ ")).toBe(10_000);
    expect(parseTopup("٥٠٠٠٠٠٠٠")).toBe(50_000_000);
    expect(parseTopup("100000")).toBe(100_000);
  });
  it.each(["", "9999", "50000001", "-10000", "1e5", "10000.5", "0xFFFF"])("rejects %s", value => {
    expect(parseTopup(value)).toBeNull();
  });
  it("rejects fractional values at the payment boundary", () => {
    expect(validTopup(20_000.1)).toBe(false);
  });
});
