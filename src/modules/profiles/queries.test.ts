import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock("@/lib/db", () => ({
  prisma: { profile: { findUnique: mocks.findUnique } },
}));

import { encryptNationalId } from "./national-id-crypto";
import { computeMissingFields, getProfileForRegistration, type RegistrationPrefill } from "./queries";

describe("registration prefill", () => {
  const previousKey = process.env.NATIONAL_ID_KEY;

  beforeAll(() => {
    process.env.NATIONAL_ID_KEY = "b".repeat(64);
  });

  afterAll(() => {
    if (previousKey === undefined) delete process.env.NATIONAL_ID_KEY;
    else process.env.NATIONAL_ID_KEY = previousKey;
  });

  beforeEach(() => {
    mocks.findUnique.mockReset();
  });

  it("decrypts the owner's national ID and reports missing required fields", async () => {
    mocks.findUnique.mockResolvedValue({
      firstName: "Sample",
      lastName: "Player",
      birthDate: new Date("1996-05-14T00:00:00.000Z"),
      gender: "FEMALE",
      nationalIdEnc: encryptNationalId("0499370899"),
      federationCode: "DEMO-24816",
      fideId: "99990001",
      ratingClassical: 1780,
      ratingRapid: null,
      ratingBlitz: 1710,
      clubs: "Demo Chess Club (sample)",
      provinceId: "prov_tehran",
      cityId: "city_tehran",
    });

    const prefill = await getProfileForRegistration("user_1");

    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user_1" }, select: expect.objectContaining({ nationalIdEnc: true }) }),
    );
    expect(prefill).toMatchObject({
      firstName: "Sample",
      lastName: "Player",
      birthDate: "1996-05-14",
      gender: "FEMALE",
      nationalId: "0499370899",
      federationCode: "DEMO-24816",
      ratingClassical: 1780,
      ratingRapid: null,
      provinceId: "prov_tehran",
      cityId: "city_tehran",
    });
    expect(prefill.missingFields(["firstName", "nationalId", "ratingBlitz", "clubs", "cityId"])).toEqual([]);
    expect(prefill.missingFields(["ratingRapid", "nationalId", "federationCode"])).toEqual(["ratingRapid"]);
  });

  it("returns empty prefill when the user has no profile row", async () => {
    mocks.findUnique.mockResolvedValue(null);
    const prefill = await getProfileForRegistration("user_2");
    expect(prefill.nationalId).toBeNull();
    expect(prefill.firstName).toBeNull();
    expect(prefill.missingFields(["firstName", "nationalId"])).toEqual(["firstName", "nationalId"]);
  });

  it("treats empty strings and nulls as missing and keeps provided values", () => {
    const prefill: RegistrationPrefill = {
      firstName: "  ",
      lastName: "Player",
      birthDate: null,
      gender: null,
      nationalId: "0499370899",
      federationCode: "",
      fideId: null,
      ratingClassical: 0,
      ratingRapid: null,
      ratingBlitz: null,
      clubs: null,
      provinceId: null,
      cityId: null,
    };
    expect(computeMissingFields(prefill, ["firstName", "lastName", "nationalId", "ratingClassical", "federationCode"])).toEqual([
      "firstName",
      "federationCode",
    ]);
  });
});
