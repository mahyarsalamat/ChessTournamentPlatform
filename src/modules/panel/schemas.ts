import { z } from "zod";
import { normalizeDigits } from "@/lib/numbers";
import { PROFILE_FIELD_KEYS } from "@/modules/profiles/queries";

export const PANEL_PAGE_SIZE = 20;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length > 0 ? value : null))
    .nullable()
    .optional();

const intOrNull = z
  .number()
  .int()
  .nullable()
  .optional()
  .transform((value) => value ?? null);

export const chessResultsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase();
      return url.protocol === "https:" && (host === "chess-results.com" || host.endsWith(".chess-results.com"));
    } catch {
      return false;
    }
  }, { message: "chessResultsHost" })
  .transform((value) => (value.length > 0 ? value : null))
  .nullable()
  .optional();

export const feeRuleInputSchema = z.object({
  id: z.string().trim().max(64).optional(),
  labelFa: z.string().trim().min(1, "required").max(100),
  labelEn: optionalText(100),
  amountToman: z.number().int().min(0).max(1_000_000_000),
  hostCityOnly: z.boolean().default(false),
  gender: z.enum(["MALE", "FEMALE"]).nullable().optional().transform((v) => v ?? null),
  minAge: intOrNull,
  maxAge: intOrNull,
  isDefault: z.boolean().default(false),
});

export type FeeRuleInput = z.infer<typeof feeRuleInputSchema>;

export const sectionInputSchema = z.object({
  id: z.string().trim().max(64).optional(),
  nameFa: z.string().trim().min(1, "required").max(100),
  nameEn: optionalText(100),
  capacity: z.number().int().min(0).max(100_000),
  womenOnly: z.boolean().default(false),
  seniorsMinAge: intOrNull,
  maxAge: intOrNull,
  ratingMin: intOrNull,
  ratingMax: intOrNull,
  feeRules: z.array(feeRuleInputSchema).max(20).default([]),
});

export type SectionInput = z.infer<typeof sectionInputSchema>;

export const dormInputSchema = z.object({
  id: z.string().trim().max(64).optional(),
  nameFa: z.string().trim().min(1, "required").max(100),
  nameEn: optionalText(100),
  priceToman: z.number().int().min(0).max(1_000_000_000),
  capacity: z.number().int().min(0).max(100_000),
  descriptionFa: optionalText(500),
});

export const resultInputSchema = z.object({
  rank: z.number().int().min(1).max(1000),
  playerName: z.string().trim().min(1, "required").max(200),
  score: z.number().min(0).max(1000),
});

const dateTimeString = z.string().trim().min(1, "required").refine((v) => !Number.isNaN(Date.parse(v)), {
  message: "invalidDateTime",
});

export const tournamentInputSchema = z.object({
  titleFa: z.string().trim().min(1, "required").max(200),
  titleEn: optionalText(200),
  descriptionFa: optionalText(5000),
  descriptionEn: optionalText(5000),
  mode: z.enum(["ONLINE", "IN_PERSON"]),
  timeControl: z.enum(["CLASSICAL", "RAPID", "BLITZ"]),
  provinceId: z.string().trim().max(64).nullable().optional().transform((v) => v ?? null),
  cityId: z.string().trim().max(64).nullable().optional().transform((v) => v ?? null),
  venueText: optionalText(500),
  startsAt: dateTimeString,
  endsAt: dateTimeString,
  registrationOpensAt: dateTimeString,
  registrationClosesAt: dateTimeString,
  chessResultsUrl: chessResultsUrlSchema,
  requiredFields: z.array(z.enum(PROFILE_FIELD_KEYS)).max(PROFILE_FIELD_KEYS.length).default([]),
  womenOnly: z.boolean().default(false),
  seniorsMinAge: intOrNull,
  maxAge: intOrNull,
  ratingMin: intOrNull,
  ratingMax: intOrNull,
  sections: z.array(sectionInputSchema).max(30).default([]),
  dorms: z.array(dormInputSchema).max(30).default([]),
  results: z.array(resultInputSchema).max(100).default([]),
});

export type TournamentInput = z.infer<typeof tournamentInputSchema>;

export type PublishIssue = { path: string; code: string };

function feeRuleHasConditions(rule: FeeRuleInput): boolean {
  return rule.hostCityOnly || rule.gender !== null || rule.minAge !== null || rule.maxAge !== null;
}

/**
 * Rules that must hold before a tournament may be published (drafts may be
 * incomplete). Returns localized-message codes with form paths.
 */
export function validateForPublish(input: TournamentInput): PublishIssue[] {
  const issues: PublishIssue[] = [];
  if (input.sections.length === 0) issues.push({ path: "sections", code: "sectionsRequired" });

  input.sections.forEach((section, sectionIndex) => {
    const defaults = section.feeRules.filter((rule) => rule.isDefault);
    if (defaults.length === 0) {
      issues.push({ path: `sections.${sectionIndex}.feeRules`, code: "defaultFeeRuleRequired" });
    } else if (defaults.length > 1) {
      issues.push({ path: `sections.${sectionIndex}.feeRules`, code: "multipleDefaultFeeRules" });
    }
    defaults.forEach((rule) => {
      if (feeRuleHasConditions(rule)) {
        const ruleIndex = section.feeRules.indexOf(rule);
        issues.push({ path: `sections.${sectionIndex}.feeRules.${ruleIndex}`, code: "defaultFeeRuleHasConditions" });
      }
    });
    if (hasSectionAgeProblem(section)) {
      issues.push({ path: `sections.${sectionIndex}`, code: "ageRangeInvalid" });
    }
  });

  const opens = Date.parse(input.registrationOpensAt);
  const closes = Date.parse(input.registrationClosesAt);
  const starts = Date.parse(input.startsAt);
  const ends = Date.parse(input.endsAt);
  if (!(opens < closes)) issues.push({ path: "registrationOpensAt", code: "registrationWindowInvalid" });
  if (!(closes <= starts)) issues.push({ path: "registrationClosesAt", code: "registrationWindowInvalid" });
  if (!(starts < ends)) issues.push({ path: "endsAt", code: "datesOutOfOrder" });
  const range = (min: number | null, max: number | null) => min === null || max === null || min <= max;
  if (!range(input.ratingMin, input.ratingMax)) issues.push({ path: "ratingMin", code: "ratingRangeInvalid" });
  if (!range(input.seniorsMinAge, input.maxAge)) issues.push({ path: "seniorsMinAge", code: "ageRangeInvalid" });

  return issues;
}

function hasSectionAgeProblem(section: SectionInput): boolean {
  return section.seniorsMinAge !== null && section.maxAge !== null && section.seniorsMinAge > section.maxAge;
}

export function slugifyTitle(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug;
}

export function normalizeIntInput(value: string): number | null {
  const cleaned = normalizeDigits(value.trim().replace(/,/g, ""));
  if (cleaned === "") return null;
  if (!/^-?\d+$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}

export const organizerProfileInputSchema = z.object({
  nameFa: z.string().trim().min(1, "required").max(120),
  nameEn: optionalText(120),
  bio: optionalText(2000),
  contactPhone: optionalText(32),
  contactTelegram: optionalText(100),
});

export type OrganizerProfileInput = z.infer<typeof organizerProfileInputSchema>;

export const roleChangeSchema = z.object({
  role: z.enum(["PLAYER", "ORGANIZER", "ADMIN"]),
});

export const commissionSchema = z.object({
  percent: z.number().int().min(0).max(100),
});

export const commissionOverrideSchema = z.object({
  percent: z.number().int().min(0).max(100).nullable(),
});

export const tournamentStatusSchema = z.object({
  action: z.enum(["publish", "unpublish", "cancel"]),
});

export const walletAdjustmentSchema = z.object({
  userId: z.string().trim().min(1, "required").max(64),
  amountToman: z.number().int().refine((v) => v !== 0, { message: "amountZero" }).refine((v) => Math.abs(v) <= 1_000_000_000, { message: "amountTooLarge" }),
  reason: z.string().trim().min(1, "required").max(300),
});

export const tournamentFileRoleSchema = z.enum(["REGULATIONS", "SCHEDULE", "PRIZES", "POSTER", "OTHER"]);
