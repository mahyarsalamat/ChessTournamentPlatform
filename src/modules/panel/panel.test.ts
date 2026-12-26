import { describe, expect, it } from "vitest";
import {
  assertAdmin,
  assertCanManageTournament,
  assertPanelAccess,
  canAccessPanel,
  canManageTournament,
  canUseAdmin,
  PanelError,
} from "./errors";
import { buildCsv, csvCell } from "./csv";
import {
  chessResultsUrlSchema,
  slugifyTitle,
  tournamentInputSchema,
  validateForPublish,
  type TournamentInput,
} from "./schemas";
import { visibleNationalId } from "./registrations";
import { computeCommission, effectiveCommissionPercent, splitEntryFee } from "@/modules/wallet/calc";
import { applyWalletAmount, canApplyAdjustment } from "@/modules/wallet/calc";

const anon = null;
const player = { id: "player-1", username: "player", role: "PLAYER" as const };
const organizer = { id: "org-1", username: "organizer", role: "ORGANIZER" as const };
const otherOrganizer = { id: "org-2", username: "other", role: "ORGANIZER" as const };
const admin = { id: "admin-1", username: "admin", role: "ADMIN" as const };

describe("panel authorization matrix", () => {
  it("anonymous actor cannot access panel, admin or tournaments", () => {
    expect(canAccessPanel(anon)).toBe(false);
    expect(canUseAdmin(anon)).toBe(false);
    expect(canManageTournament(anon, "org-1")).toBe(false);
    expect(() => assertPanelAccess(anon)).toThrowError(PanelError);
    expect(() => assertAdmin(anon)).toThrowError(PanelError);
    expect(() => assertCanManageTournament(anon, "org-1")).toThrowError(PanelError);
  });

  it("player cannot access panel, admin or manage tournaments", () => {
    expect(canAccessPanel(player)).toBe(false);
    expect(canUseAdmin(player)).toBe(false);
    expect(canManageTournament(player, "org-1")).toBe(false);
    expect(() => assertPanelAccess(player)).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it("owning organizer can access panel and own tournaments but not admin", () => {
    expect(canAccessPanel(organizer)).toBe(true);
    expect(canUseAdmin(organizer)).toBe(false);
    expect(canManageTournament(organizer, "org-1")).toBe(true);
    expect(() => assertCanManageTournament(organizer, "org-1")).not.toThrow();
    expect(() => assertAdmin(organizer)).toThrow();
  });

  it("another organizer cannot manage someone else's tournament", () => {
    expect(canAccessPanel(otherOrganizer)).toBe(true);
    expect(canManageTournament(otherOrganizer, "org-1")).toBe(false);
    expect(() => assertCanManageTournament(otherOrganizer, "org-1")).toThrowError(
      expect.objectContaining({ code: "forbidden" }),
    );
  });

  it("admin can access panel, admin areas and every tournament", () => {
    expect(canAccessPanel(admin)).toBe(true);
    expect(canUseAdmin(admin)).toBe(true);
    expect(canManageTournament(admin, "org-1")).toBe(true);
    expect(canManageTournament(admin, "org-2")).toBe(true);
    expect(() => assertAdmin(admin)).not.toThrow();
  });
});

function validInput(overrides: Partial<TournamentInput> = {}): TournamentInput {
  return {
    titleFa: "مسابقه نمونه",
    titleEn: null,
    descriptionFa: null,
    descriptionEn: null,
    mode: "IN_PERSON",
    timeControl: "CLASSICAL",
    provinceId: null,
    cityId: null,
    venueText: null,
    startsAt: "2026-04-10T05:30:00.000Z",
    endsAt: "2026-04-12T14:30:00.000Z",
    registrationOpensAt: "2026-03-01T00:00:00.000Z",
    registrationClosesAt: "2026-04-09T20:29:00.000Z",
    chessResultsUrl: null,
    requiredFields: ["firstName"],
    womenOnly: false,
    seniorsMinAge: null,
    maxAge: null,
    ratingMin: null,
    ratingMax: null,
    sections: [
      {
        nameFa: "آزاد",
        nameEn: null,
        capacity: 50,
        womenOnly: false,
        seniorsMinAge: null,
        maxAge: null,
        ratingMin: null,
        ratingMax: null,
        feeRules: [
          { labelFa: "ورودیه", labelEn: null, amountToman: 200000, hostCityOnly: false, gender: null, minAge: null, maxAge: null, isDefault: true },
        ],
      },
    ],
    dorms: [],
    results: [],
    ...overrides,
  };
}

describe("tournament publish validation", () => {
  it("accepts a valid tournament", () => {
    expect(validateForPublish(validInput())).toEqual([]);
  });

  it("rejects publishing without any section", () => {
    const issues = validateForPublish(validInput({ sections: [] }));
    expect(issues).toContainEqual({ path: "sections", code: "sectionsRequired" });
  });

  it("rejects a section without a default fee rule", () => {
    const input = validInput();
    input.sections[0].feeRules[0].isDefault = false;
    const issues = validateForPublish(input);
    expect(issues).toContainEqual({ path: "sections.0.feeRules", code: "defaultFeeRuleRequired" });
  });

  it("rejects a default fee rule with conditions", () => {
    const input = validInput();
    input.sections[0].feeRules[0].hostCityOnly = true;
    const issues = validateForPublish(input);
    expect(issues.some((issue) => issue.code === "defaultFeeRuleHasConditions")).toBe(true);
  });

  it("rejects registration closing after the tournament starts", () => {
    const issues = validateForPublish(validInput({ registrationClosesAt: "2026-04-11T00:00:00.000Z" }));
    expect(issues.some((issue) => issue.code === "registrationWindowInvalid")).toBe(true);
  });

  it("rejects endsAt before startsAt", () => {
    const issues = validateForPublish(validInput({ endsAt: "2026-04-09T00:00:00.000Z" }));
    expect(issues.some((issue) => issue.code === "datesOutOfOrder")).toBe(true);
  });

  it("only accepts chess-results.com hosts", () => {
    expect(chessResultsUrlSchema.safeParse("https://chess-results.com/tnr123.aspx").success).toBe(true);
    expect(chessResultsUrlSchema.safeParse("https://www.chess-results.com/tnr123.aspx").success).toBe(true);
    expect(chessResultsUrlSchema.safeParse("https://example.com/tnr123").success).toBe(false);
    expect(chessResultsUrlSchema.safeParse("https://chess-results.com.evil.example/tnr").success).toBe(false);
    expect(chessResultsUrlSchema.safeParse("http://chess-results.com/tnr").success).toBe(false);
  });

  it("parses a full valid input through the zod schema", () => {
    expect(tournamentInputSchema.safeParse(validInput()).success).toBe(true);
  });
});

describe("csv export", () => {
  it("prefixes a UTF-8 BOM and escapes quotes and commas", () => {
    const csv = buildCsv([["نام", "مبلغ"], ["علی \"قهرمان\", تهران", 1000]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"علی ""قهرمان"", تهران"');
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell(null)).toBe("");
  });
});

describe("national ID visibility", () => {
  const snapshot = { nationalId: "0499370899" };
  it("shows the national ID only when required and consented", () => {
    expect(visibleNationalId({ requiredFields: ["nationalId"], nationalIdConsent: true, formSnapshot: snapshot })).toBe("0499370899");
    expect(visibleNationalId({ requiredFields: ["firstName"], nationalIdConsent: true, formSnapshot: snapshot })).toBe("");
    expect(visibleNationalId({ requiredFields: ["nationalId"], nationalIdConsent: false, formSnapshot: snapshot })).toBe("");
    expect(visibleNationalId({ requiredFields: ["nationalId"], nationalIdConsent: true, formSnapshot: {} })).toBe("");
  });
});

describe("money calculations", () => {
  it("splits entry fees with integer commission", () => {
    expect(computeCommission(199999, 10)).toBe(19999);
    expect(splitEntryFee(200000, 10)).toEqual({
      grossToman: 200000,
      commissionPercent: 10,
      commissionToman: 20000,
      organizerShareToman: 180000,
    });
    expect(effectiveCommissionPercent(null, 15)).toBe(15);
    expect(effectiveCommissionPercent(5, 15)).toBe(5);
    expect(effectiveCommissionPercent(0, 15)).toBe(0);
  });

  it("applies wallet adjustments without going negative", () => {
    expect(applyWalletAmount(1000, 500)).toBe(1500);
    expect(canApplyAdjustment(1000, -1000)).toBe(true);
    expect(canApplyAdjustment(1000, -1001)).toBe(false);
    expect(canApplyAdjustment(1000, 0)).toBe(false);
  });
});

describe("slugifyTitle", () => {
  it("slugifies English titles and falls back to empty for Persian-only titles", () => {
    expect(slugifyTitle("Tehran Classical Championship!")).toBe("tehran-classical-championship");
    expect(slugifyTitle("مسابقه نمونه")).toBe("");
  });
});
