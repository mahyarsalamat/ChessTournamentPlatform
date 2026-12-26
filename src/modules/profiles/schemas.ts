import { z } from "zod";
import { tehranDateIso } from "@/lib/age";
import { isValidIranianNationalId, normalizeNationalId } from "./national-id";

/**
 * Shared by the profile forms and the PATCH /api/profile route handler.
 * Empty inputs become null; every profile field is optional.
 * Issue messages are stable codes translated on the client.
 */

export const GENDERS = ["MALE", "FEMALE"] as const;
export type GenderValue = (typeof GENDERS)[number];

function nullIfEmpty(value: string): string | null {
  return value === "" ? null : value;
}

export function isValidBirthDate(value: string, now: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return false;
  // Compare against today's calendar date in Tehran, matching the date picker's max date.
  return value <= tehranDateIso(now);
}

function optionalText(max: number, code: string) {
  return z
    .string()
    .trim()
    .max(max, code)
    .nullish()
    .transform((value) => nullIfEmpty(value ?? ""));
}

const birthDateSchema = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value ?? "")
  .superRefine((value, ctx) => {
    if (value !== "" && !isValidBirthDate(value)) {
      ctx.addIssue({ code: "custom", message: "birthDateInvalid" });
    }
  })
  .transform(nullIfEmpty);

const genderSchema = z
  .union([z.enum(GENDERS, { error: "genderInvalid" }), z.literal(""), z.null(), z.undefined()])
  .transform((value) => (value ? value : null));

const nationalIdSchema = z
  .string()
  .nullish()
  .transform((value) => (value == null ? value : normalizeNationalId(value)))
  .superRefine((value, ctx) => {
    if (typeof value === "string" && value !== "" && !isValidIranianNationalId(value)) {
      ctx.addIssue({ code: "custom", message: "nationalIdInvalid" });
    }
  })
  .transform((value) => {
    // undefined = leave the stored value untouched; "" or null = clear it.
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  });

const ratingSchema = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value ?? "")
  .superRefine((value, ctx) => {
    if (value === "") return;
    if (!/^\d{1,4}$/.test(value) || Number(value) > 3500) {
      ctx.addIssue({ code: "custom", message: "ratingInvalid" });
    }
  })
  .transform((value) => (value === "" ? null : Number(value)));

const fideIdSchema = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value ?? "")
  .superRefine((value, ctx) => {
    if (value !== "" && !/^\d{4,12}$/.test(value)) {
      ctx.addIssue({ code: "custom", message: "fideIdInvalid" });
    }
  })
  .transform(nullIfEmpty);

const locationIdSchema = z
  .string()
  .trim()
  .max(64, "locationInvalid")
  .nullish()
  .transform((value) => nullIfEmpty(value ?? ""));

export const identitySchema = z.object({
  firstName: optionalText(50, "firstNameTooLong"),
  lastName: optionalText(50, "lastNameTooLong"),
  birthDate: birthDateSchema,
  gender: genderSchema,
  nationalId: nationalIdSchema,
  federationCode: optionalText(50, "federationCodeTooLong"),
});

export const chessSchema = z.object({
  fideId: fideIdSchema,
  ratingClassical: ratingSchema,
  ratingRapid: ratingSchema,
  ratingBlitz: ratingSchema,
  clubs: optionalText(200, "clubsTooLong"),
});

export const locationSchema = z
  .object({
    provinceId: locationIdSchema,
    cityId: locationIdSchema,
  })
  .superRefine((values, ctx) => {
    if (values.cityId !== null && values.provinceId === null) {
      ctx.addIssue({ code: "custom", path: ["cityId"], message: "cityRequiresProvince" });
    }
  });

export const preferencesSchema = z.object({
  notificationsEnabled: z.boolean({ error: "preferencesInvalid" }),
});

export const PROFILE_SECTIONS = ["identity", "chess", "location", "preferences"] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export const profilePatchSchema = z.discriminatedUnion("section", [
  z.object({ section: z.literal("identity"), values: identitySchema }),
  z.object({ section: z.literal("chess"), values: chessSchema }),
  z.object({ section: z.literal("location"), values: locationSchema }),
  z.object({ section: z.literal("preferences"), values: preferencesSchema }),
]);

export type IdentityInput = z.input<typeof identitySchema>;
export type IdentityValues = z.output<typeof identitySchema>;
export type ChessInput = z.input<typeof chessSchema>;
export type ChessValues = z.output<typeof chessSchema>;
export type LocationInput = z.input<typeof locationSchema>;
export type LocationValues = z.output<typeof locationSchema>;
export type PreferencesInput = z.input<typeof preferencesSchema>;
export type PreferencesValues = z.output<typeof preferencesSchema>;
