import { prisma } from "@/lib/db";
import { decryptNationalId, encryptNationalId } from "./national-id-crypto";
import { maskNationalId } from "./national-id";
import type { ChessValues, GenderValue, IdentityValues, LocationValues, PreferencesValues } from "./schemas";

export type ProfileValidationIssue = { path: string[]; code: string };

export class ProfileValidationError extends Error {
  readonly issues: ProfileValidationIssue[];

  constructor(issues: ProfileValidationIssue[]) {
    super("Profile validation failed");
    this.name = "ProfileValidationError";
    this.issues = issues;
  }
}

export type OwnerProfile = {
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  gender: GenderValue | null;
  /** Decrypted plaintext, returned only to its owner. */
  nationalId: string | null;
  nationalIdMasked: string | null;
  federationCode: string | null;
  fideId: string | null;
  ratingClassical: number | null;
  ratingRapid: number | null;
  ratingBlitz: number | null;
  clubs: string | null;
  provinceId: string | null;
  cityId: string | null;
  notificationsEnabled: boolean;
};

export type IdentitySaveResult = {
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  gender: GenderValue | null;
  federationCode: string | null;
  hasNationalId: boolean;
  nationalIdMasked: string | null;
};

export const emptyOwnerProfile: OwnerProfile = {
  firstName: null,
  lastName: null,
  birthDate: null,
  gender: null,
  nationalId: null,
  nationalIdMasked: null,
  federationCode: null,
  fideId: null,
  ratingClassical: null,
  ratingRapid: null,
  ratingBlitz: null,
  clubs: null,
  provinceId: null,
  cityId: null,
  notificationsEnabled: true,
};

function dateToIso(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function isoToDate(value: string | null): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

/**
 * The owner's own profile read. This is the only place the encrypted national ID
 * is decrypted for display; every other reader must use explicit selects that
 * omit `nationalIdEnc`.
 */
export async function getOwnerProfile(userId: string): Promise<OwnerProfile> {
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
      notificationsEnabled: true,
    },
  });
  if (!row) return { ...emptyOwnerProfile };

  const nationalId = row.nationalIdEnc ? decryptNationalId(row.nationalIdEnc) : null;
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    birthDate: dateToIso(row.birthDate),
    gender: row.gender,
    nationalId,
    nationalIdMasked: nationalId ? maskNationalId(nationalId) : null,
    federationCode: row.federationCode,
    fideId: row.fideId,
    ratingClassical: row.ratingClassical,
    ratingRapid: row.ratingRapid,
    ratingBlitz: row.ratingBlitz,
    clubs: row.clubs,
    provinceId: row.provinceId,
    cityId: row.cityId,
    notificationsEnabled: row.notificationsEnabled,
  };
}

export async function updateIdentity(userId: string, values: IdentityValues): Promise<IdentitySaveResult> {
  const data: {
    firstName: string | null;
    lastName: string | null;
    birthDate: Date | null;
    gender: GenderValue | null;
    federationCode: string | null;
    nationalIdEnc?: string | null;
  } = {
    firstName: values.firstName,
    lastName: values.lastName,
    birthDate: isoToDate(values.birthDate),
    gender: values.gender,
    federationCode: values.federationCode,
  };
  if (values.nationalId !== undefined) {
    data.nationalIdEnc = values.nationalId === null ? null : encryptNationalId(values.nationalId);
  }

  const row = await prisma.profile.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
    select: { nationalIdEnc: true },
  });

  // The response only carries the masked form; plaintext never travels back.
  const savedPlain = row.nationalIdEnc ? decryptNationalId(row.nationalIdEnc) : null;
  return {
    firstName: values.firstName,
    lastName: values.lastName,
    birthDate: values.birthDate,
    gender: values.gender,
    federationCode: values.federationCode,
    hasNationalId: row.nationalIdEnc !== null,
    nationalIdMasked: savedPlain ? maskNationalId(savedPlain) : null,
  };
}

export async function updateChess(userId: string, values: ChessValues): Promise<ChessValues> {
  const data = {
    fideId: values.fideId,
    ratingClassical: values.ratingClassical,
    ratingRapid: values.ratingRapid,
    ratingBlitz: values.ratingBlitz,
    clubs: values.clubs,
  };
  await prisma.profile.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
    select: { id: true },
  });
  return values;
}

export async function updateLocation(userId: string, values: LocationValues): Promise<LocationValues> {
  if (values.cityId !== null && values.provinceId === null) {
    throw new ProfileValidationError([{ path: ["cityId"], code: "cityRequiresProvince" }]);
  }
  if (values.provinceId !== null) {
    const province = await prisma.province.findUnique({ where: { id: values.provinceId }, select: { id: true } });
    if (!province) {
      throw new ProfileValidationError([{ path: ["provinceId"], code: "provinceInvalid" }]);
    }
    if (values.cityId !== null) {
      const city = await prisma.city.findUnique({ where: { id: values.cityId }, select: { provinceId: true } });
      if (!city) {
        throw new ProfileValidationError([{ path: ["cityId"], code: "cityInvalid" }]);
      }
      if (city.provinceId !== values.provinceId) {
        throw new ProfileValidationError([{ path: ["cityId"], code: "cityProvinceMismatch" }]);
      }
    }
  }

  const data = { provinceId: values.provinceId, cityId: values.cityId };
  await prisma.profile.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
    select: { id: true },
  });
  return values;
}

export async function updatePreferences(userId: string, values: PreferencesValues): Promise<PreferencesValues> {
  await prisma.profile.upsert({
    where: { userId },
    create: { userId, notificationsEnabled: values.notificationsEnabled },
    update: { notificationsEnabled: values.notificationsEnabled },
    select: { id: true },
  });
  return values;
}
