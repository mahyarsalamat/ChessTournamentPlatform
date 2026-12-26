import type { DormType, FeeRule, Gender, Tournament, TournamentSection } from "@prisma/client";
import { utcToTehranLocal } from "@/lib/tehran-time";
import { isIsoCalendarDate } from "@/modules/tournaments/schemas";

export type Participant = {
  birthDate?: string | null; // Gregorian YYYY-MM-DD, as entered on the form
  gender?: Gender | null;
  cityId?: string | null;
  ratingClassical?: number | null;
  ratingRapid?: number | null;
  ratingBlitz?: number | null;
  nationalId?: string | null;
  nationalIdConsent?: boolean;
  [field: string]: string | number | boolean | null | undefined;
};

type Restrictions = Pick<TournamentSection, "womenOnly" | "seniorsMinAge" | "maxAge" | "ratingMin" | "ratingMax">;
type Rule = Pick<FeeRule, "id" | "priority" | "isDefault" | "amountToman" | "hostCityOnly" | "gender" | "minAge" | "maxAge" | "ratingMin" | "ratingMax">;
export type QuoteInput = {
  tournament: Pick<Tournament, "startsAt" | "timeControl" | "cityId"> & Partial<Restrictions>;
  section: Restrictions & { feeRules: readonly Rule[] };
  participant: Participant;
  dormType?: Pick<DormType, "id" | "priceToman"> | null;
};

type Reason = "womenOnly" | "birthDateMissing" | "minAge" | "maxAge" | "ratingMissing" | "ratingMin" | "ratingMax";
type ErrorCode = "NOT_ELIGIBLE" | "NO_FEE_RULE" | "INVALID_AMOUNT" | "NOT_PUBLISHED" | "REGISTRATION_CLOSED"
  | "DEADLINE_PASSED" | "SECTION_FULL" | "DORM_FULL" | "ALREADY_REGISTERED" | "INVALID_SECTION"
  | "INVALID_DORM" | "INVALID_NATIONAL_ID" | "CONSENT_REQUIRED" | "RESERVATION_NOT_FOUND" | "USER_NOT_FOUND";

export class RegistrationError extends Error {
  constructor(readonly code: ErrorCode, readonly reason?: Reason) {
    super(code);
  }
}

export function reservationExpiresAt(now: Date) {
  return new Date(now.getTime() + 15 * 60_000);
}

function ageAtStart(birth: string | null | undefined, startsAt: Date) {
  if (!birth || !isIsoCalendarDate(birth)) return null;
  const start = utcToTehranLocal(startsAt).date;
  if (birth > start) return null;
  return Number(start.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(start.slice(5) < birth.slice(5));
}

function outside(value: number | null, min?: number | null, max?: number | null) {
  if (min == null && max == null) return null;
  if (value == null || !Number.isInteger(value)) return "missing";
  if (min != null && value < min) return "low";
  if (max != null && value > max) return "high";
  return null;
}

function restrictionFailure(limits: Partial<Restrictions>, gender: Participant["gender"], age: number | null, rating: number | null): Reason | null {
  if (limits.womenOnly && gender !== "FEMALE") return "womenOnly";
  switch (outside(age, limits.seniorsMinAge, limits.maxAge)) {
    case "missing": return "birthDateMissing";
    case "low": return "minAge";
    case "high": return "maxAge";
  }
  switch (outside(rating, limits.ratingMin, limits.ratingMax)) {
    case "missing": return "ratingMissing";
    case "low": return "ratingMin";
    case "high": return "ratingMax";
    default: return null;
  }
}

export function quoteRegistration({ tournament, section, participant, dormType }: QuoteInput) {
  const age = ageAtStart(participant.birthDate, tournament.startsAt);
  const rating = ({
    CLASSICAL: participant.ratingClassical, RAPID: participant.ratingRapid, BLITZ: participant.ratingBlitz,
  })[tournament.timeControl] ?? null;
  for (const limits of [tournament, section]) {
    const reason = restrictionFailure(limits, participant.gender, age, rating);
    if (reason) return { code: "NOT_ELIGIBLE", reason } as const;
  }

  const rules = [...section.feeRules].sort((a, b) => a.priority - b.priority);
  const matched = rules.find(r => !r.isDefault &&
    (!r.hostCityOnly || (tournament.cityId != null && tournament.cityId === participant.cityId)) &&
    (r.gender == null || r.gender === participant.gender) &&
    !outside(age, r.minAge, r.maxAge) && !outside(rating, r.ratingMin, r.ratingMax)
  ) ?? rules.find(r => r.isDefault && !r.hostCityOnly && r.gender == null && r.minAge == null &&
    r.maxAge == null && r.ratingMin == null && r.ratingMax == null);
  if (!matched) throw new RegistrationError("NO_FEE_RULE");

  const entryFee = matched.amountToman;
  const dormFee = dormType?.priceToman ?? 0;
  const total = entryFee + dormFee;
  if (![entryFee, dormFee, total].every(n => Number.isInteger(n) && n >= 0 && n <= 2_147_483_647)) {
    throw new RegistrationError("INVALID_AMOUNT");
  }
  const breakdown = [{ kind: "entry", id: matched.id, amountToman: entryFee }];
  if (dormType) breakdown.push({ kind: "dorm", id: dormType.id, amountToman: dormFee });
  return { entryFee, dormFee, total, feeRuleId: matched.id, breakdown };
}
