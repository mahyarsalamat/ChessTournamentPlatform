import { prisma } from "@/lib/db";
import { decryptNationalId } from "./national-id-crypto";
import type { GenderValue } from "./schemas";

export const PROFILE_FIELD_KEYS = [
  "firstName",
  "lastName",
  "birthDate",
  "gender",
  "nationalId",
  "federationCode",
  "fideId",
  "ratingClassical",
  "ratingRapid",
  "ratingBlitz",
  "clubs",
  "provinceId",
  "cityId",
] as const;

export type ProfileFieldKey = (typeof PROFILE_FIELD_KEYS)[number];

/** Flat prefill values for the Step 4A registration form. */
export type RegistrationPrefill = {
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  gender: GenderValue | null;
  /** Decrypted only for the authenticated owner's own registration prefill. */
  nationalId: string | null;
  federationCode: string | null;
  fideId: string | null;
  ratingClassical: number | null;
  ratingRapid: number | null;
  ratingBlitz: number | null;
  clubs: string | null;
  provinceId: string | null;
  cityId: string | null;
};

export type ProfileForRegistration = RegistrationPrefill & {
  /** Required field keys (from Tournament.requiredFields) that have no profile value. */
  missingFields(requiredFields: readonly string[]): string[];
};

const emptyPrefill: RegistrationPrefill = {
  firstName: null,
  lastName: null,
  birthDate: null,
  gender: null,
  nationalId: null,
  federationCode: null,
  fideId: null,
  ratingClassical: null,
  ratingRapid: null,
  ratingBlitz: null,
  clubs: null,
  provinceId: null,
  cityId: null,
};

export function computeMissingFields(prefill: RegistrationPrefill, requiredFields: readonly string[]): string[] {
  const values = prefill as Record<string, unknown>;
  return requiredFields.filter((field) => {
    const value = values[field];
    return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
  });
}

/**
 * Owner-scoped read used by the registration flow (Step 4A). It is only valid
 * when `userId` is the authenticated user's own id: the decrypted national ID
 * belongs in their own prefilled registration form. No other query may select
 * `nationalIdEnc`.
 */
export async function getProfileForRegistration(userId: string): Promise<ProfileForRegistration> {
  const row = await prisma.profile.findUnique({
    where: { userId },
    select: {
      firstName: true,
      lastName: true,
      birthDate: true,
      gender: true,
      nationalIdEnc: true,
      federationCode: true,
      fideId: true,
      ratingClassical: true,
      ratingRapid: true,
      ratingBlitz: true,
      clubs: true,
      provinceId: true,
      cityId: true,
    },
  });

  const prefill: RegistrationPrefill = row
    ? {
        firstName: row.firstName,
        lastName: row.lastName,
        birthDate: row.birthDate ? row.birthDate.toISOString().slice(0, 10) : null,
        gender: row.gender,
        nationalId: row.nationalIdEnc ? decryptNationalId(row.nationalIdEnc) : null,
        federationCode: row.federationCode,
        fideId: row.fideId,
        ratingClassical: row.ratingClassical,
        ratingRapid: row.ratingRapid,
        ratingBlitz: row.ratingBlitz,
        clubs: row.clubs,
        provinceId: row.provinceId,
        cityId: row.cityId,
      }
    : { ...emptyPrefill };

  return {
    ...prefill,
    missingFields: (requiredFields) => computeMissingFields(prefill, requiredFields),
  };
}

export type ProvinceOption = {
  id: string;
  nameFa: string;
  nameEn: string;
  cities: { id: string; nameFa: string; nameEn: string }[];
};

/** Location options for selects; a single query, no per-province city queries. */
export async function getProvinceOptions(): Promise<ProvinceOption[]> {
  const provinces = await prisma.province.findMany({
    orderBy: { nameEn: "asc" },
    select: {
      id: true,
      nameFa: true,
      nameEn: true,
      cities: {
        orderBy: { nameEn: "asc" },
        select: { id: true, nameFa: true, nameEn: true },
      },
    },
  });
  return provinces;
}
