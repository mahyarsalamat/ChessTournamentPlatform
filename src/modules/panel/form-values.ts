import { normalizeDigits } from "@/lib/numbers";
import { tehranLocalToUtc, utcToTehranLocal } from "@/lib/tehran-time";
import type { TournamentInput } from "./schemas";
import { PROFILE_FIELD_KEYS, type ProfileFieldKey } from "@/modules/profiles/queries";

export type FeeRuleForm = {
  id?: string;
  labelFa: string;
  labelEn: string;
  amountToman: string;
  hostCityOnly: boolean;
  gender: "" | "MALE" | "FEMALE";
  minAge: string;
  maxAge: string;
  isDefault: boolean;
};

export type SectionForm = {
  id?: string;
  nameFa: string;
  nameEn: string;
  capacity: string;
  womenOnly: boolean;
  seniorsMinAge: string;
  maxAge: string;
  ratingMin: string;
  ratingMax: string;
  feeRules: FeeRuleForm[];
};

export type DormForm = {
  id?: string;
  nameFa: string;
  nameEn: string;
  priceToman: string;
  capacity: string;
  descriptionFa: string;
};

export type DateTimeForm = { date: string; time: string };

export type TournamentFormValues = {
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  mode: "ONLINE" | "IN_PERSON";
  timeControl: "CLASSICAL" | "RAPID" | "BLITZ";
  provinceId: string;
  cityId: string;
  venueText: string;
  startsAt: DateTimeForm;
  endsAt: DateTimeForm;
  registrationOpensAt: DateTimeForm;
  registrationClosesAt: DateTimeForm;
  chessResultsUrl: string;
  requiredFields: ProfileFieldKey[];
  womenOnly: boolean;
  seniorsMinAge: string;
  maxAge: string;
  ratingMin: string;
  ratingMax: string;
  sections: SectionForm[];
  dorms: DormForm[];
  results: { rank: string; playerName: string; score: string }[];
};

function parseIntOrNull(value: string): number | null {
  const cleaned = normalizeDigits(value.trim().replace(/,/g, ""));
  if (cleaned === "") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

function parseAmount(value: string): number {
  const parsed = parseIntOrNull(value);
  return parsed === null ? -1 : parsed;
}

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toUtcIso(field: DateTimeForm): string {
  const date = tehranLocalToUtc(field.date, field.time || "00:00");
  return date ? date.toISOString() : "";
}

/** Converts the editable form values into the shared zod input shape. */
export function tournamentFormToInput(values: TournamentFormValues): TournamentInput {
  return {
    titleFa: values.titleFa.trim(),
    titleEn: textOrNull(values.titleEn),
    descriptionFa: textOrNull(values.descriptionFa),
    descriptionEn: textOrNull(values.descriptionEn),
    mode: values.mode,
    timeControl: values.timeControl,
    provinceId: values.provinceId || null,
    cityId: values.cityId || null,
    venueText: textOrNull(values.venueText),
    startsAt: toUtcIso(values.startsAt),
    endsAt: toUtcIso(values.endsAt),
    registrationOpensAt: toUtcIso(values.registrationOpensAt),
    registrationClosesAt: toUtcIso(values.registrationClosesAt),
    chessResultsUrl: textOrNull(values.chessResultsUrl),
    requiredFields: values.requiredFields.filter((field) =>
      (PROFILE_FIELD_KEYS as readonly string[]).includes(field),
    ),
    womenOnly: values.womenOnly,
    seniorsMinAge: parseIntOrNull(values.seniorsMinAge),
    maxAge: parseIntOrNull(values.maxAge),
    ratingMin: parseIntOrNull(values.ratingMin),
    ratingMax: parseIntOrNull(values.ratingMax),
    sections: values.sections.map((section) => ({
      ...(section.id ? { id: section.id } : {}),
      nameFa: section.nameFa.trim(),
      nameEn: textOrNull(section.nameEn),
      capacity: parseAmount(section.capacity),
      womenOnly: section.womenOnly,
      seniorsMinAge: parseIntOrNull(section.seniorsMinAge),
      maxAge: parseIntOrNull(section.maxAge),
      ratingMin: parseIntOrNull(section.ratingMin),
      ratingMax: parseIntOrNull(section.ratingMax),
      feeRules: section.feeRules.map((rule) => ({
        ...(rule.id ? { id: rule.id } : {}),
        labelFa: rule.labelFa.trim(),
        labelEn: textOrNull(rule.labelEn),
        amountToman: parseAmount(rule.amountToman),
        hostCityOnly: rule.hostCityOnly,
        gender: rule.gender || null,
        minAge: parseIntOrNull(rule.minAge),
        maxAge: parseIntOrNull(rule.maxAge),
        isDefault: rule.isDefault,
      })),
    })),
    dorms: values.dorms.map((dorm) => ({
      ...(dorm.id ? { id: dorm.id } : {}),
      nameFa: dorm.nameFa.trim(),
      nameEn: textOrNull(dorm.nameEn),
      priceToman: parseAmount(dorm.priceToman),
      capacity: parseAmount(dorm.capacity),
      descriptionFa: textOrNull(dorm.descriptionFa),
    })),
    results: values.results
      .filter((result) => result.playerName.trim().length > 0)
      .map((result) => ({
        rank: parseAmount(result.rank),
        playerName: result.playerName.trim(),
        score: Number(normalizeDigits(result.score.trim().replace(",", "."))) || 0,
      })),
  };
}

export function dateTimeFormFromDate(date: Date): DateTimeForm {
  return utcToTehranLocal(date);
}
