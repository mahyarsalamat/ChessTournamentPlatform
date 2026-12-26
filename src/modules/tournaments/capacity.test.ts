import { describe, expect, it } from "vitest";
import {
  activeRegistrationWhere,
  isActiveRegistration,
  seatsLeft,
  seatsSummary,
  totalSeatsSummary,
} from "./capacity";

const now = new Date("2026-12-26T12:00:00.000Z");

describe("capacity rules", () => {
  it("counts confirmed registrations and unexpired pending reservations only", () => {
    expect(isActiveRegistration({ status: "CONFIRMED", reservedUntil: null }, now)).toBe(true);
    expect(
      isActiveRegistration({ status: "PENDING_PAYMENT", reservedUntil: new Date(now.getTime() + 60_000) }, now),
    ).toBe(true);
    expect(isActiveRegistration({ status: "PENDING_PAYMENT", reservedUntil: now }, now)).toBe(false);
    expect(
      isActiveRegistration({ status: "PENDING_PAYMENT", reservedUntil: new Date(now.getTime() - 1) }, now),
    ).toBe(false);
    expect(isActiveRegistration({ status: "PENDING_PAYMENT", reservedUntil: null }, now)).toBe(false);
    expect(isActiveRegistration({ status: "CANCELED", reservedUntil: null }, now)).toBe(false);
    expect(isActiveRegistration({ status: "EXPIRED", reservedUntil: null }, now)).toBe(false);
  });

  it("builds the equivalent database predicate", () => {
    expect(activeRegistrationWhere(now)).toEqual({
      OR: [{ status: "CONFIRMED" }, { status: "PENDING_PAYMENT", reservedUntil: { gt: now } }],
    });
  });

  it("subtracts active registrations from capacity and never goes negative", () => {
    expect(seatsLeft(24, 5)).toBe(19);
    expect(seatsLeft(8, 8)).toBe(0);
    expect(seatsLeft(8, 12)).toBe(0);
    expect(seatsLeft(0, 0)).toBe(0);
  });

  it("summarizes individual sections for progress bars", () => {
    expect(seatsSummary(10, 4)).toEqual({ capacity: 10, taken: 4, left: 6, isFull: false, fillPercent: 40 });
    expect(seatsSummary(10, 12)).toEqual({ capacity: 10, taken: 10, left: 0, isFull: true, fillPercent: 100 });
    expect(seatsSummary(0, 0)).toEqual({ capacity: 0, taken: 0, left: 0, isFull: true, fillPercent: 100 });
  });

  it("sums remaining seats across sections", () => {
    expect(
      totalSeatsSummary([
        { capacity: 10, activeCount: 8 },
        { capacity: 5, activeCount: 5 },
      ]),
    ).toEqual({ capacity: 15, taken: 13, left: 2, isFull: false, fillPercent: 87 });
  });
});
