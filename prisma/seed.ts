import { readFileSync } from "node:fs";
import { hash } from "@node-rs/argon2";
import { PrismaClient } from "@prisma/client";

type SeedCity = [nameFa: string, nameEn: string, lat: number, lng: number];
type SeedProvince = {
  nameFa: string;
  nameEn: string;
  lat: number;
  lng: number;
  cities: SeedCity[];
};
type SeedData = { provinces: SeedProvince[] };

/** Shared password for the three demo accounts. Documented in README.md. */
const DEMO_PASSWORD = "ChessDemo2026";

const ARGON2_OPTIONS = {
  // Algorithm.Argon2id (2); numeric because the package exports an ambient const enum.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

const seedData = JSON.parse(readFileSync(new URL("./seed-data.json", import.meta.url), "utf8")) as SeedData;

function assertSeedData(data: SeedData): void {
  if (data.provinces.length !== 31) {
    throw new Error(`Expected 31 provinces, found ${data.provinces.length}`);
  }
  const cityCount = data.provinces.reduce((total, province) => total + province.cities.length, 0);
  if (cityCount < 50) throw new Error(`Expected at least 50 cities, found ${cityCount}`);
  for (const province of data.provinces) {
    if (!Number.isFinite(province.lat) || !Number.isFinite(province.lng)) {
      throw new Error(`Province ${province.nameEn} has invalid coordinates`);
    }
    for (const city of province.cities) {
      if (!Number.isFinite(city[2]) || !Number.isFinite(city[3])) {
        throw new Error(`City ${city[1]} has invalid coordinates`);
      }
    }
  }
}

async function main(): Promise<void> {
  assertSeedData(seedData);
  const prisma = new PrismaClient();

  try {
    const passwordHash = await hash(DEMO_PASSWORD, ARGON2_OPTIONS);

    let cityCount = 0;
    const provinceIds = new Map<string, string>();
    const cityIds = new Map<string, string>();

    for (const province of seedData.provinces) {
      const provinceRow = await prisma.province.upsert({
        where: { nameFa: province.nameFa },
        create: {
          nameFa: province.nameFa,
          nameEn: province.nameEn,
          lat: province.lat,
          lng: province.lng,
        },
        update: {
          nameEn: province.nameEn,
          lat: province.lat,
          lng: province.lng,
        },
        select: { id: true },
      });
      provinceIds.set(province.nameEn, provinceRow.id);

      for (const [nameFa, nameEn, lat, lng] of province.cities) {
        const cityRow = await prisma.city.upsert({
          where: { provinceId_nameFa: { provinceId: provinceRow.id, nameFa } },
          create: { provinceId: provinceRow.id, nameFa, nameEn, lat, lng },
          update: { nameEn, lat, lng },
          select: { id: true },
        });
        cityIds.set(`${province.nameEn}/${nameEn}`, cityRow.id);
        cityCount += 1;
      }
    }

    async function upsertUser(
      username: string,
      role: "ADMIN" | "ORGANIZER" | "PLAYER",
      contact: { phone?: string; email?: string },
    ) {
      return prisma.user.upsert({
        where: { username },
        create: {
          username,
          passwordHash,
          role,
          phone: contact.phone ?? null,
          email: contact.email ?? null,
          profile: { create: {} },
        },
        update: {
          passwordHash,
          role,
          phone: contact.phone ?? null,
          email: contact.email ?? null,
        },
        select: { id: true },
      });
    }

    const admin = await upsertUser("admin_demo", "ADMIN", { phone: "09120000001" });
    const organizer = await upsertUser("organizer_demo", "ORGANIZER", { phone: "09120000002" });
    const player = await upsertUser("player_demo", "PLAYER", { email: "player@example.com" });

    // Keep the admin and organizer profiles empty if missing; never overwrite edits.
    for (const account of [admin, organizer]) {
      await prisma.profile.upsert({
        where: { userId: account.id },
        create: { userId: account.id },
        update: {},
      });
    }

    const tehranProvinceId = provinceIds.get("Tehran");
    const tehranCityId = cityIds.get("Tehran/Tehran");
    if (!tehranProvinceId || !tehranCityId) {
      throw new Error("Tehran province/city is missing from the seed data");
    }

    const playerBirthDate = new Date("1996-05-14T00:00:00.000Z");
    const playerData = {
      firstName: "Sample",
      lastName: "Player",
      birthDate: playerBirthDate,
      gender: "FEMALE" as const,
      nationalIdEnc: null,
      federationCode: "DEMO-24816",
      fideId: "99990001",
      ratingClassical: 1780,
      ratingRapid: 1755,
      ratingBlitz: 1710,
      clubs: "Demo Chess Club (sample)",
      provinceId: tehranProvinceId,
      cityId: tehranCityId,
      notificationsEnabled: true,
    };

    // Partly filled, clearly fictional demo profile: identity basics, chess
    // details and location, with the national ID deliberately left empty.
    await prisma.profile.upsert({
      where: { userId: player.id },
      create: { userId: player.id, ...playerData },
      update: playerData,
    });

    const [provinceTotal, cityTotal, userTotal] = await Promise.all([
      prisma.province.count(),
      prisma.city.count(),
      prisma.user.count(),
    ]);

    console.log(
      `Seed complete: ${seedData.provinces.length} provinces (${provinceTotal} in DB), ${cityCount} cities (${cityTotal} in DB), ${userTotal} users.`,
    );
    console.log("Demo accounts (shared password: " + DEMO_PASSWORD + "): admin_demo, organizer_demo, player_demo");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
