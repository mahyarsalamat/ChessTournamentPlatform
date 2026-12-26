import { describe, expect, it } from "vitest";
import { isActiveRegistration } from "@/modules/tournaments/capacity";
import { quoteRegistration, reservationExpiresAt, type Participant, type QuoteInput } from "./quote";

type Rule = QuoteInput["section"]["feeRules"][number];
const fallback: Rule = {
  id: "open", isDefault: true, priority: 1, amountToman: 500_000, hostCityOnly: false,
  gender: null, minAge: null, maxAge: null, ratingMin: null, ratingMax: null,
};
const discount = { ...fallback, id: "discount", isDefault: false, priority: 3, amountToman: 300_000 };
const tournament = {
  cityId: "host", startsAt: new Date("2026-03-19T21:00:00Z"), timeControl: "RAPID",
} as const;
const section = {
  womenOnly: false, seniorsMinAge: null, maxAge: null, ratingMin: null, ratingMax: null, feeRules: [fallback],
};

describe("quoteRegistration", () => {
  it.each<[string, Partial<Rule>, Participant, Participant]>([
    ["women", { gender: "FEMALE" }, { gender: "FEMALE" }, { gender: "MALE" }],
    ["seniors on the Tehran start date", { minAge: 60 }, { birthDate: "1966-03-20" }, { birthDate: "1966-03-21" }],
    ["age band", { minAge: 10, maxAge: 12 }, { birthDate: "2014-03-20" }, { birthDate: "2013-03-20" }],
    ["host city", { hostCityOnly: true }, { cityId: "host" }, { cityId: "away" }],
    ["rapid rating", { ratingMin: 1500, ratingMax: 1800 }, { ratingRapid: 1800 }, { ratingRapid: 1801, ratingClassical: 1600 }],
  ])("matches %s and falls back otherwise", (_, condition, yes, no) => {
    const quote = (participant: Participant) => quoteRegistration({
      tournament, participant, section: { ...section, feeRules: [fallback, { ...discount, ...condition }] },
    });
    expect(quote(yes)).toMatchObject({ feeRuleId: "discount", entryFee: 300_000 });
    expect(quote(no)).toMatchObject({ feeRuleId: "open", dormFee: 0, total: 500_000 });
    expect(quote({})).toMatchObject({ feeRuleId: "open" });
  });

  it("uses the first complete match in priority order without changing the input", () => {
    const feeRules = Object.freeze([
      { ...discount, gender: "FEMALE" as const }, fallback,
      { ...discount, id: "local", priority: 2, gender: "FEMALE" as const, hostCityOnly: true },
    ]);
    const quote = (cityId: string) => quoteRegistration({
      tournament, section: { ...section, feeRules }, participant: { cityId, gender: "FEMALE" },
    });
    expect(quote("host")).toMatchObject({ feeRuleId: "local" });
    expect(quote("away")).toMatchObject({ feeRuleId: "discount" });
  });

  it("adds the flat dorm price in integer Toman", () => {
    expect(quoteRegistration({ tournament, section, participant: {}, dormType: { id: "bed", priceToman: 120_000 } }))
      .toEqual({ entryFee: 500_000, dormFee: 120_000, total: 620_000, feeRuleId: "open", breakdown: [
        { kind: "entry", id: "open", amountToman: 500_000 }, { kind: "dorm", id: "bed", amountToman: 120_000 },
      ] });
    expect(() => quoteRegistration({ tournament, section, participant: {}, dormType: { id: "bed", priceToman: 0.5 } }))
      .toThrow("INVALID_AMOUNT");
  });

  it.each<[Partial<QuoteInput["section"]>, Participant, string]>([
    [{ womenOnly: true }, { gender: "MALE" }, "womenOnly"],
    [{ seniorsMinAge: 60 }, { birthDate: "1966-03-21" }, "minAge"],
    [{ maxAge: 18 }, {}, "birthDateMissing"],
    [{ maxAge: 18 }, { birthDate: "2007-03-20" }, "maxAge"],
    [{ ratingMin: 1500 }, { ratingRapid: 1499 }, "ratingMin"],
    [{ ratingMax: 1800 }, { ratingRapid: 1801 }, "ratingMax"],
    [{ ratingMax: 1800 }, {}, "ratingMissing"],
  ])("checks section %o before pricing", (limits, participant, reason) => {
    expect(quoteRegistration({ tournament, section: { ...section, ...limits }, participant }))
      .toEqual({ code: "NOT_ELIGIBLE", reason });
  });
});

it("holds a seat for exactly 15 minutes across midnight", () => {
  const start = new Date("2026-12-31T23:50:00Z");
  const reservedUntil = reservationExpiresAt(start);
  expect(reservedUntil.toISOString()).toBe("2027-01-01T00:05:00.000Z");
  const hold = { status: "PENDING_PAYMENT", reservedUntil } as const;
  expect(isActiveRegistration(hold, new Date(start.getTime() + 899_999))).toBe(true);
  expect(isActiveRegistration(hold, reservedUntil)).toBe(false);
});
