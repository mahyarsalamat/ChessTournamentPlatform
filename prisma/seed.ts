import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hash } from "@node-rs/argon2";
import {
  PrismaClient,
  type Prisma,
  type RegistrationStatus,
  type TournamentFileRole,
  type TournamentMode,
  type TimeControl,
} from "@prisma/client";
import {
  fileExtension,
  UPLOAD_TYPES,
  validateUpload,
  type UploadKind,
} from "../src/lib/uploads.ts";
import { DEMO_ADMIN_USERNAME, DEMO_PASSWORD, DEMO_PLAYER_USERNAME } from "../src/lib/demo-accounts.ts";
import { createStorageProvider, type StorageProvider } from "../src/providers/storage/index.ts";
import { parsePuzzlePgn } from "../src/modules/puzzles/pgn.ts";
import { computePuzzleImportWindows, nextTehranMidnight } from "../src/modules/puzzles/schedule.ts";

type SeedCity = [nameFa: string, nameEn: string, lat: number, lng: number];
type SeedProvince = {
  nameFa: string;
  nameEn: string;
  lat: number;
  lng: number;
  cities: SeedCity[];
};
type SeedData = { provinces: SeedProvince[] };

/** Shared password for the demo accounts (see src/lib/demo-accounts.ts). */

const ARGON2_OPTIONS = {
  // Algorithm.Argon2id (2); numeric because the package exports an ambient const enum.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

function seedDir(): string {
  return path.dirname(fileURLToPath(import.meta.url));
}

function loadSeedData(): SeedData {
  try {
    return JSON.parse(readFileSync(path.join(seedDir(), "seed-data.json"), "utf8")) as SeedData;
  } catch {
    // Bundled server code (demo reset) resolves files from the project root.
    return JSON.parse(readFileSync(path.join(process.cwd(), "prisma", "seed-data.json"), "utf8")) as SeedData;
  }
}

function resolveAssetsDir(): string {
  const besideSeed = path.join(seedDir(), "..", "seed-assets");
  return existsSync(besideSeed) ? besideSeed : path.join(process.cwd(), "seed-assets");
}

const seedData = loadSeedData();
const assetsDir = resolveAssetsDir();
const FILLER_USERNAME_PREFIX = "filler_player_";
const FILLER_COUNT = 12;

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

// Seed files are validated with the same helper the upload flow will use.
type LoadedAsset = {
  data: Uint8Array;
  mime: string;
  size: number;
  originalName: string;
  extension: string;
};
const assetCache = new Map<string, LoadedAsset>();

function loadAsset(filename: string): LoadedAsset {
  const cached = assetCache.get(filename);
  if (cached) return cached;
  const extension = fileExtension(filename) as UploadKind;
  const type = UPLOAD_TYPES[extension];
  if (!type) throw new Error(`Seed asset ${filename} has an unsupported extension`);
  const data = new Uint8Array(readFileSync(path.join(assetsDir, filename)));
  const validated = validateUpload({ data, originalName: filename, declaredMime: type.mime });
  const asset: LoadedAsset = {
    data,
    mime: validated.mime,
    size: validated.size,
    originalName: validated.originalName,
    extension,
  };
  assetCache.set(filename, asset);
  return asset;
}

async function uploadSeedAsset(storage: StorageProvider, filename: string): Promise<{ asset: LoadedAsset; path: string }> {
  const asset = loadAsset(filename);
  const stored = await storage.put({ data: asset.data, extension: asset.extension, mime: asset.mime });
  return { asset, path: stored.path };
}

async function removeOldObject(storage: StorageProvider, oldPath: string | null | undefined, newPath: string): Promise<void> {
  if (!oldPath || oldPath === newPath) return;
  try {
    await storage.delete(oldPath);
  } catch {
    // Best-effort cleanup of the superseded random file; the database already
    // points at the new copy.
  }
}

// ---------------------------------------------------------------------------
// Fictional demo content. Every name, venue, amount and description is sample
// content and is marked with "(نمونه)" / "(sample)".
// ---------------------------------------------------------------------------

type SeedFeeRule = {
  labelFa: string;
  labelEn: string;
  amountToman: number;
  priority: number;
  hostCityOnly?: boolean;
  gender?: "MALE" | "FEMALE";
  maxAge?: number;
  minAge?: number;
  isDefault: boolean;
};

type SeedSection = {
  nameFa: string;
  nameEn: string;
  capacity: number;
  womenOnly?: boolean;
  seniorsMinAge?: number;
  maxAge?: number;
  ratingMin?: number;
  ratingMax?: number;
  feeRules: SeedFeeRule[];
};

type SeedDorm = {
  nameFa: string;
  nameEn: string;
  priceToman: number;
  capacity: number;
  descriptionFa: string;
};

type SeedTournamentFile = {
  role: TournamentFileRole;
  asset: string;
};

type SeedResult = {
  rank: number;
  playerName: string;
  score: number;
};

type SeedTournament = {
  slug: string;
  organizerSlug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  mode: TournamentMode;
  timeControl: TimeControl;
  cityKey: string | null;
  venueText: string | null;
  startDay: number;
  startHour: number;
  startMinute?: number;
  endDay: number;
  endHour: number;
  endMinute?: number;
  registrationOpenDay: number;
  registrationCloseDay: number;
  registrationCloseHour?: number;
  chessResultsUrl: string | null;
  requiredFields: string[];
  womenOnly?: boolean;
  seniorsMinAge?: number;
  maxAge?: number;
  ratingMin?: number;
  ratingMax?: number;
  sections: SeedSection[];
  dorms: SeedDorm[];
  files: SeedTournamentFile[];
  results: SeedResult[];
};

// Every seeded section has one default rule so the advertised lowest fee and
// the first applicable fee can always be resolved.
function openSection(
  nameFa: string,
  nameEn: string,
  capacity: number,
  hostFee: number,
  defaultFee: number,
  hostLabel = "ورودیهٔ بازیکنان شهر میزبان (نمونه)",
  defaultLabel = "ورودیهٔ آزاد (نمونه)",
): SeedSection {
  return {
    nameFa,
    nameEn,
    capacity,
    feeRules: [
      { labelFa: hostLabel, labelEn: "Host-city player fee (sample)", amountToman: hostFee, priority: 1, hostCityOnly: true, isDefault: false },
      { labelFa: defaultLabel, labelEn: "Open entry fee (sample)", amountToman: defaultFee, priority: 2, isDefault: true },
    ],
  };
}

function sampleFiles(poster: string, schedule = "schedule-sample.txt", extras: SeedTournamentFile[] = []): SeedTournamentFile[] {
  return [
    { role: "REGULATIONS", asset: "regulations-sample.pdf" },
    { role: "SCHEDULE", asset: schedule },
    ...extras,
    { role: "POSTER", asset: poster },
  ];
}

const ORGANIZERS = [
  {
    username: "organizer_demo",
    slug: "meydan-sample",
    nameFa: "باشگاه شطرنج میدان نمونه (نمونه)",
    nameEn: "Meydan Sample Chess Club (sample)",
    phone: "09120000002",
    telegram: "meydan_sample",
    logo: "logo-meydan-sample.png",
    bio: "باشگاه شطرنج میدان نمونه با میزبانی رویدادهای فکری، رپید و بلیتز در تهران. همهٔ رویدادها و نام‌ها ساختگی‌اند (نمونه).\nMeydan Sample Chess Club hosts sample classical, rapid and blitz events in Tehran. All events and names are fictional (sample).",
  },
  {
    username: "organizer_ala",
    slug: "ala-sample",
    nameFa: "آکادمی شطرنج الا نمونه (نمونه)",
    nameEn: "Ala Sample Chess Academy (sample)",
    phone: "09120000003",
    telegram: "ala_sample",
    logo: "logo-ala-sample.png",
    bio: "آکادمی شطرنج الا نمونه با تمرکز بر آموزش نوجوانان و برگزاری مسابقات شهرستانی (نمونه).\nAla Sample Chess Academy focuses on youth coaching and regional sample tournaments (sample).",
  },
  {
    username: "organizer_pars",
    slug: "pars-sample",
    nameFa: "خانهٔ شطرنج پارس نمونه (نمونه)",
    nameEn: "Pars Sample Chess House (sample)",
    phone: "09120000004",
    telegram: "pars_sample",
    logo: "logo-pars-sample.png",
    bio: "خانهٔ شطرنج پارس نمونه برگزارکنندهٔ رویدادهای آنلاین و حضوری در چند استان است (نمونه).\nPars Sample Chess House runs online and in-person sample events across several provinces (sample).",
  },
] as const;

function tournamentSpecs(): SeedTournament[] {
  return [
    {
      slug: "tehran-classical-championship-sample",
      organizerSlug: "meydan-sample",
      titleFa: "قهرمانی فکری تهران (نمونه)",
      titleEn: "Tehran Classical Championship (sample)",
      descriptionFa:
        "رویداد سه‌بخشی فکری برای جدول‌های آزاد، بانوان و نوجوانان زیر ۱۴ سال با خوابگاه‌های اقامتی و تخفیف ویژهٔ بازیکنان شهر میزبان. همهٔ جزئیات این رویداد نمونه است.",
      descriptionEn:
        "A three-section classical event with open, women and under-14 junior tables, on-site dormitory options and a discount for Tehran players. All details are sample content.",
      mode: "IN_PERSON",
      timeControl: "CLASSICAL",
      cityKey: "Tehran/Tehran",
      venueText: "سالن شطرنج نمونهٔ تهران، خیابان نمونه، پلاک ۱ (نمونه)",
      startDay: 14,
      startHour: 9,
      endDay: 18,
      endHour: 18,
      registrationOpenDay: -20,
      registrationCloseDay: 10,
      registrationCloseHour: 23,
      chessResultsUrl: null,
      requiredFields: ["fideId", "ratingClassical"],
      sections: [
        openSection("آزاد (نمونه)", "Open (sample)", 30, 1_500_000, 2_000_000),
        {
          nameFa: "بانوان (نمونه)",
          nameEn: "Women (sample)",
          capacity: 8,
          womenOnly: true,
          feeRules: [
            {
              labelFa: "ورودیهٔ بانوان شهر میزبان (نمونه)",
              labelEn: "Host-city women fee (sample)",
              amountToman: 900_000,
              priority: 1,
              hostCityOnly: true,
              gender: "FEMALE",
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ بانوان (نمونه)",
              labelEn: "Women entry fee (sample)",
              amountToman: 1_200_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
        {
          nameFa: "نوجوانان زیر ۱۴ سال (نمونه)",
          nameEn: "Juniors under 14 (sample)",
          capacity: 16,
          maxAge: 14,
          feeRules: [
            {
              labelFa: "ورودیهٔ نوجوانان شهر میزبان (نمونه)",
              labelEn: "Host-city junior fee (sample)",
              amountToman: 600_000,
              priority: 1,
              hostCityOnly: true,
              maxAge: 14,
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ نوجوانان (نمونه)",
              labelEn: "Juniors entry fee (sample)",
              amountToman: 800_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [
        {
          nameFa: "اتاق چهارنفره (نمونه)",
          nameEn: "4-bed shared room (sample)",
          priceToman: 800_000,
          capacity: 20,
          descriptionFa: "اقامت اشتراکی چهارنفره در خوابگاه نمونه.",
        },
        {
          nameFa: "اتاق دونفره (نمونه)",
          nameEn: "Twin room (sample)",
          priceToman: 1_500_000,
          capacity: 12,
          descriptionFa: "اتاق دونفره با امکانات پایه در خوابگاه نمونه.",
        },
        {
          nameFa: "اتاق خصوصی (نمونه)",
          nameEn: "Private room (sample)",
          priceToman: 2_800_000,
          capacity: 4,
          descriptionFa: "اتاق خصوصی یک‌نفره در خوابگاه نمونه.",
        },
      ],
      files: sampleFiles("poster-classical-sample.png", "schedule-sample.txt", [
        { role: "PRIZES", asset: "prizes-sample.pdf" },
        { role: "OTHER", asset: "notes-sample.txt" },
      ]),
      results: [],
    },
    {
      slug: "isfahan-rapid-cup-sample",
      organizerSlug: "ala-sample",
      titleFa: "جام رپید اصفهان (نمونه)",
      titleEn: "Isfahan Rapid Cup (sample)",
      descriptionFa:
        "جام رپید یک‌روزه با جدول آزاد و جایزهٔ نقدی نمونه. این رویداد در نسخهٔ نمایشی عمداً کاملاً پر شده است تا حالت ظرفیت کامل آزموده شود.",
      descriptionEn:
        "A one-day rapid cup with a single open section and sample cash prizes. This demo event is intentionally fully booked to exercise the full-capacity state.",
      mode: "IN_PERSON",
      timeControl: "RAPID",
      cityKey: "Isfahan/Isfahan",
      venueText: "خانهٔ شطرنج نمونهٔ اصفهان، خیابان نمونه، پلاک ۲ (نمونه)",
      startDay: 5,
      startHour: 9,
      endDay: 5,
      endHour: 18,
      registrationOpenDay: -12,
      registrationCloseDay: 4,
      registrationCloseHour: 23,
      chessResultsUrl: "https://chess-results.com/tnr000002.aspx?lan=1",
      requiredFields: [],
      sections: [openSection("آزاد (نمونه)", "Open (sample)", 12, 500_000, 700_000, "ورودیهٔ بازیکنان اصفهان (نمونه)", "ورودیهٔ آزاد (نمونه)")],
      dorms: [],
      files: sampleFiles("poster-rapid-sample.png", "schedule-sample.txt", [{ role: "PRIZES", asset: "prizes-sample.pdf" }]),
      results: [],
    },
    {
      slug: "online-blitz-spring-sample",
      organizerSlug: "pars-sample",
      titleFa: "بلیتز آنلاین بهاری (نمونه)",
      titleEn: "Spring Online Blitz (sample)",
      descriptionFa:
        "تورنمنت بلیتز آنلاین سریع با هفت دور و ورودیهٔ کم. پیوند سامانهٔ بازی و جزئیات اتصال در آیین‌نامهٔ نمونه آمده است.",
      descriptionEn:
        "A fast online blitz tournament with seven rounds and a low entry fee. The sample regulations include the playing platform and connection details.",
      mode: "ONLINE",
      timeControl: "BLITZ",
      cityKey: null,
      venueText: null,
      startDay: 2,
      startHour: 17,
      endDay: 2,
      endHour: 20,
      registrationOpenDay: -5,
      registrationCloseDay: 1,
      registrationCloseHour: 23,
      chessResultsUrl: "https://chess-results.com/tnr000003.aspx?lan=1",
      requiredFields: [],
      sections: [
        {
          nameFa: "بلیتز آزاد (نمونه)",
          nameEn: "Open Blitz (sample)",
          capacity: 64,
          feeRules: [
            {
              labelFa: "ورودیهٔ بلیتز آنلاین (نمونه)",
              labelEn: "Online blitz entry fee (sample)",
              amountToman: 250_000,
              priority: 1,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [],
      files: sampleFiles("poster-online-sample.png", "schedule-online-sample.txt", [{ role: "OTHER", asset: "notes-sample.txt" }]),
      results: [],
    },
    {
      slug: "mashhad-womens-rapid-sample",
      organizerSlug: "pars-sample",
      titleFa: "رپید بانوان مشهد (نمونه)",
      titleEn: "Mashhad Women's Rapid (sample)",
      descriptionFa:
        "مسابقهٔ رپید ویژهٔ بانوان با ظرفیت محدود و تخفیف بانوان مشهد. ثبت‌نام این رویداد هنوز آغاز نشده است.",
      descriptionEn:
        "A women-only rapid event with limited seats and a discount for Mashhad players. Registration for this event has not opened yet.",
      mode: "IN_PERSON",
      timeControl: "RAPID",
      cityKey: "Razavi Khorasan/Mashhad",
      venueText: "سالن شطرنج نمونهٔ مشهد، بلوار نمونه، پلاک ۳ (نمونه)",
      startDay: 9,
      startHour: 9,
      endDay: 9,
      endHour: 17,
      registrationOpenDay: 2,
      registrationCloseDay: 7,
      registrationCloseHour: 23,
      chessResultsUrl: null,
      requiredFields: ["federationCode"],
      womenOnly: true,
      sections: [
        {
          nameFa: "بانوان آزاد (نمونه)",
          nameEn: "Women Open (sample)",
          capacity: 24,
          womenOnly: true,
          feeRules: [
            {
              labelFa: "ورودیهٔ بانوان مشهد (نمونه)",
              labelEn: "Mashhad women fee (sample)",
              amountToman: 450_000,
              priority: 1,
              hostCityOnly: true,
              gender: "FEMALE",
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ بانوان (نمونه)",
              labelEn: "Women entry fee (sample)",
              amountToman: 600_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [],
      files: sampleFiles("poster-rapid-sample.png"),
      results: [],
    },
    {
      slug: "shiraz-seniors-classical-sample",
      organizerSlug: "ala-sample",
      titleFa: "فکری پیشکسوتان شیراز (نمونه)",
      titleEn: "Shiraz Seniors Classical (sample)",
      descriptionFa:
        "مسابقهٔ فکری ویژهٔ پیشکسوتان ۶۰ سال و بالاتر با تخفیف ویژهٔ بازیکنان شهر میزبان. همهٔ اطلاعات نمونه است.",
      descriptionEn:
        "A classical event for seniors aged 60 and over, with a host-city discount for Shiraz players. All details are sample content.",
      mode: "IN_PERSON",
      timeControl: "CLASSICAL",
      cityKey: "Fars/Shiraz",
      venueText: "خانهٔ شطرنج نمونهٔ شیراز، خیابان نمونه، پلاک ۴ (نمونه)",
      startDay: 21,
      startHour: 9,
      endDay: 21,
      endHour: 18,
      registrationOpenDay: -7,
      registrationCloseDay: 17,
      registrationCloseHour: 23,
      chessResultsUrl: null,
      requiredFields: [],
      seniorsMinAge: 60,
      sections: [
        {
          nameFa: "پیشکسوتان ۶۰+ (نمونه)",
          nameEn: "Seniors 60+ (sample)",
          capacity: 20,
          seniorsMinAge: 60,
          feeRules: [
            {
              labelFa: "ورودیهٔ پیشکسوتان شیراز (نمونه)",
              labelEn: "Host-city seniors fee (sample)",
              amountToman: 350_000,
              priority: 1,
              hostCityOnly: true,
              minAge: 60,
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ پیشکسوتان (نمونه)",
              labelEn: "Seniors entry fee (sample)",
              amountToman: 500_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [],
      files: sampleFiles("poster-classical-sample.png"),
      results: [],
    },
    {
      slug: "tehran-youth-rapid-sample",
      organizerSlug: "meydan-sample",
      titleFa: "رپید نوجوانان تهران (نمونه)",
      titleEn: "Tehran Youth Rapid (sample)",
      descriptionFa:
        "رپید رده‌بندی‌شده برای دو گروه سنی زیر ۱۰ و زیر ۱۴ سال با ورودیهٔ مجزا و تخفیف بازیکنان تهران.",
      descriptionEn:
        "A rated rapid event for under-10 and under-14 age groups with separate entry fees and a Tehran player discount.",
      mode: "IN_PERSON",
      timeControl: "RAPID",
      cityKey: "Tehran/Tehran",
      venueText: "سالن شطرنج نمونهٔ تهران، خیابان نمونه، پلاک ۱ (نمونه)",
      startDay: 12,
      startHour: 9,
      endDay: 12,
      endHour: 17,
      registrationOpenDay: -9,
      registrationCloseDay: 8,
      registrationCloseHour: 23,
      chessResultsUrl: null,
      requiredFields: ["birthDate"],
      maxAge: 14,
      sections: [
        {
          nameFa: "زیر ۱۰ سال (نمونه)",
          nameEn: "Under 10 (sample)",
          capacity: 16,
          maxAge: 10,
          feeRules: [
            {
              labelFa: "ورودیهٔ زیر ۱۰ سال تهران (نمونه)",
              labelEn: "Host-city under-10 fee (sample)",
              amountToman: 300_000,
              priority: 1,
              hostCityOnly: true,
              maxAge: 10,
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ زیر ۱۰ سال (نمونه)",
              labelEn: "Under-10 entry fee (sample)",
              amountToman: 450_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
        {
          nameFa: "زیر ۱۴ سال (نمونه)",
          nameEn: "Under 14 (sample)",
          capacity: 24,
          maxAge: 14,
          feeRules: [
            {
              labelFa: "ورودیهٔ زیر ۱۴ سال تهران (نمونه)",
              labelEn: "Host-city under-14 fee (sample)",
              amountToman: 400_000,
              priority: 1,
              hostCityOnly: true,
              maxAge: 14,
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ زیر ۱۴ سال (نمونه)",
              labelEn: "Under-14 entry fee (sample)",
              amountToman: 550_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [],
      files: sampleFiles("poster-rapid-sample.png"),
      results: [],
    },
    {
      slug: "karaj-rating-limited-classical-sample",
      organizerSlug: "pars-sample",
      titleFa: "فکری زیر ۱۸۰۰ کرج (نمونه)",
      titleEn: "Karaj Under-1800 Classical (sample)",
      descriptionFa:
        "مسابقهٔ فکری محدود به بازیکنان با ریتینگ فیدهٔ ۱۰۰۰ تا ۱۸۰۰ و ظرفیت ۳۲ نفر. همهٔ اطلاعات نمونه است.",
      descriptionEn:
        "A classical event limited to players rated 1000–1800 FIDE with capacity for 32 players. All details are sample content.",
      mode: "IN_PERSON",
      timeControl: "CLASSICAL",
      cityKey: "Alborz/Karaj",
      venueText: "باشگاه شطرنج نمونهٔ کرج، میدان نمونه، پلاک ۵ (نمونه)",
      startDay: 30,
      startHour: 9,
      endDay: 30,
      endHour: 18,
      registrationOpenDay: -3,
      registrationCloseDay: 25,
      registrationCloseHour: 23,
      chessResultsUrl: null,
      requiredFields: ["fideId", "ratingClassical"],
      ratingMin: 1000,
      ratingMax: 1800,
      sections: [
        {
          nameFa: "زیر ۱۸۰۰ (نمونه)",
          nameEn: "Under 1800 (sample)",
          capacity: 32,
          ratingMin: 1000,
          ratingMax: 1800,
          feeRules: [
            {
              labelFa: "ورودیهٔ بازیکنان کرج (نمونه)",
              labelEn: "Karaj player fee (sample)",
              amountToman: 700_000,
              priority: 1,
              hostCityOnly: true,
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ آزاد (نمونه)",
              labelEn: "Open entry fee (sample)",
              amountToman: 900_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [],
      files: sampleFiles("poster-classical-sample.png"),
      results: [],
    },
    {
      slug: "tabriz-blitz-open-sample",
      organizerSlug: "ala-sample",
      titleFa: "بلیتز آزاد تبریز (نمونه)",
      titleEn: "Tabriz Open Blitz (sample)",
      descriptionFa:
        "بلیتز سریع عصرگاهی با نه دور در جدول آزاد و جایزهٔ نقدی نمونه. تخفیف ویژهٔ بازیکنان تبریز در نظر گرفته شده است.",
      descriptionEn:
        "An evening nine-round open blitz event with a sample cash prize fund and a discount for Tabriz players.",
      mode: "IN_PERSON",
      timeControl: "BLITZ",
      cityKey: "East Azerbaijan/Tabriz",
      venueText: "سالن نمونهٔ تبریز، خیابان نمونه، پلاک ۶ (نمونه)",
      startDay: 6,
      startHour: 16,
      endDay: 6,
      endHour: 20,
      registrationOpenDay: -8,
      registrationCloseDay: 5,
      registrationCloseHour: 23,
      chessResultsUrl: null,
      requiredFields: [],
      sections: [openSection("بلیتز آزاد (نمونه)", "Open Blitz (sample)", 40, 200_000, 300_000, "ورودیهٔ بازیکنان تبریز (نمونه)", "ورودیهٔ بلیتز آزاد (نمونه)")],
      dorms: [],
      files: sampleFiles("poster-blitz-sample.png"),
      results: [],
    },
    {
      slug: "online-rapid-weekly-sample",
      organizerSlug: "meydan-sample",
      titleFa: "رپید آنلاین هفتگی (نمونه)",
      titleEn: "Weekly Online Rapid (sample)",
      descriptionFa:
        "مسابقهٔ رپید آنلاین هفتگی با ورودیهٔ کم و جدول آزاد؛ مناسب شرکت‌کنندگان تازه‌کار و باتجربه.",
      descriptionEn:
        "A low-fee weekly online rapid tournament with an open section, suitable for new and experienced players.",
      mode: "ONLINE",
      timeControl: "RAPID",
      cityKey: null,
      venueText: null,
      startDay: 3,
      startHour: 18,
      endDay: 3,
      endHour: 21,
      registrationOpenDay: -6,
      registrationCloseDay: 1,
      registrationCloseHour: 22,
      chessResultsUrl: null,
      requiredFields: [],
      sections: [
        {
          nameFa: "رپید آزاد (نمونه)",
          nameEn: "Open Rapid (sample)",
          capacity: 100,
          feeRules: [
            {
              labelFa: "ورودیهٔ رپید آنلاین (نمونه)",
              labelEn: "Online rapid entry fee (sample)",
              amountToman: 150_000,
              priority: 1,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [],
      files: sampleFiles("poster-online-sample.png", "schedule-online-sample.txt"),
      results: [],
    },
    {
      slug: "rasht-classical-league-sample",
      organizerSlug: "pars-sample",
      titleFa: "لیگ فکری رشت (نمونه)",
      titleEn: "Rasht Classical League (sample)",
      descriptionFa:
        "لیگ فکری دو بخشی برای جدول‌های آزاد و بانوان با تخفیف بازیکنان شهر میزبان و خوابگاه محدود.",
      descriptionEn:
        "A two-section classical league with open and women tables, a host-city discount and limited dormitory space.",
      mode: "IN_PERSON",
      timeControl: "CLASSICAL",
      cityKey: "Gilan/Rasht",
      venueText: "مجموعهٔ نمونهٔ رشت، خیابان نمونه، پلاک ۷ (نمونه)",
      startDay: 25,
      startHour: 9,
      endDay: 27,
      endHour: 18,
      registrationOpenDay: -10,
      registrationCloseDay: 20,
      registrationCloseHour: 23,
      chessResultsUrl: null,
      requiredFields: [],
      sections: [
        openSection("آزاد (نمونه)", "Open (sample)", 28, 1_000_000, 1_300_000, "ورودیهٔ بازیکنان رشت (نمونه)", "ورودیهٔ آزاد (نمونه)"),
        {
          nameFa: "بانوان (نمونه)",
          nameEn: "Women (sample)",
          capacity: 12,
          womenOnly: true,
          feeRules: [
            {
              labelFa: "ورودیهٔ بانوان رشت (نمونه)",
              labelEn: "Host-city women fee (sample)",
              amountToman: 700_000,
              priority: 1,
              hostCityOnly: true,
              gender: "FEMALE",
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ بانوان (نمونه)",
              labelEn: "Women entry fee (sample)",
              amountToman: 900_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [
        {
          nameFa: "خوابگاه مشترک (نمونه)",
          nameEn: "Shared dormitory (sample)",
          priceToman: 1_200_000,
          capacity: 16,
          descriptionFa: "اتاق مشترک چهارنفره در خوابگاه نمونهٔ رشت.",
        },
        {
          nameFa: "اتاق دونفره (نمونه)",
          nameEn: "Twin room (sample)",
          priceToman: 2_000_000,
          capacity: 6,
          descriptionFa: "اتاق دونفره در خوابگاه نمونهٔ رشت.",
        },
      ],
      files: sampleFiles("poster-classical-sample.png"),
      results: [],
    },
    {
      slug: "past-isfahan-classical-sample",
      organizerSlug: "ala-sample",
      titleFa: "دورهٔ فکری پاییزی اصفهان (نمونه)",
      titleEn: "Isfahan Autumn Classical (sample)",
      descriptionFa:
        "دورهٔ فکری برگزارشده در اصفهان با دو جدول آزاد و بانوان، نتایج نهایی و آرشیو اسناد نمونه.",
      descriptionEn:
        "A completed classical event in Isfahan with open and women sections, final standings and archived sample documents.",
      mode: "IN_PERSON",
      timeControl: "CLASSICAL",
      cityKey: "Isfahan/Isfahan",
      venueText: "خانهٔ شطرنج نمونهٔ اصفهان، خیابان نمونه، پلاک ۲ (نمونه)",
      startDay: -40,
      startHour: 9,
      endDay: -36,
      endHour: 18,
      registrationOpenDay: -60,
      registrationCloseDay: -41,
      registrationCloseHour: 23,
      chessResultsUrl: "https://chess-results.com/tnr000011.aspx?lan=1",
      requiredFields: [],
      sections: [
        openSection("آزاد (نمونه)", "Open (sample)", 24, 800_000, 1_000_000, "ورودیهٔ بازیکنان اصفهان (نمونه)", "ورودیهٔ آزاد (نمونه)"),
        {
          nameFa: "بانوان (نمونه)",
          nameEn: "Women (sample)",
          capacity: 10,
          womenOnly: true,
          feeRules: [
            {
              labelFa: "ورودیهٔ بانوان اصفهان (نمونه)",
              labelEn: "Host-city women fee (sample)",
              amountToman: 550_000,
              priority: 1,
              hostCityOnly: true,
              gender: "FEMALE",
              isDefault: false,
            },
            {
              labelFa: "ورودیهٔ بانوان (نمونه)",
              labelEn: "Women entry fee (sample)",
              amountToman: 700_000,
              priority: 2,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [],
      files: sampleFiles("poster-classical-sample.png", "schedule-sample.txt", [
        { role: "PRIZES", asset: "prizes-sample.pdf" },
        { role: "OTHER", asset: "notes-sample.txt" },
      ]),
      results: [
        { rank: 1, playerName: "آرین آزمونی (نمونه / sample)", score: 8.5 },
        { rank: 2, playerName: "سارا نمونه‌کار (نمونه / sample)", score: 8 },
        { rank: 3, playerName: "کیان نمایشی (نمونه / sample)", score: 7.5 },
        { rank: 4, playerName: "نگار فرضی (نمونه / sample)", score: 7 },
        { rank: 5, playerName: "بهراد ساختگی (نمونه / sample)", score: 6.5 },
      ],
    },
    {
      slug: "past-tehran-blitz-sample",
      organizerSlug: "meydan-sample",
      titleFa: "بلیتز آزاد پاییزی تهران (نمونه)",
      titleEn: "Tehran Autumn Open Blitz (sample)",
      descriptionFa:
        "بلیتز یک‌روزهٔ برگزارشده در تهران با جدول آزاد، نفرات برتر و پیوند نتایج نمونه.",
      descriptionEn:
        "A completed one-day open blitz in Tehran with an open section, top finishers and a sample results link.",
      mode: "IN_PERSON",
      timeControl: "BLITZ",
      cityKey: "Tehran/Tehran",
      venueText: "سالن شطرنج نمونهٔ تهران، خیابان نمونه، پلاک ۱ (نمونه)",
      startDay: -12,
      startHour: 15,
      endDay: -12,
      endHour: 19,
      registrationOpenDay: -30,
      registrationCloseDay: -13,
      registrationCloseHour: 23,
      chessResultsUrl: "https://chess-results.com/tnr000012.aspx?lan=1",
      requiredFields: [],
      sections: [openSection("بلیتز آزاد (نمونه)", "Open Blitz (sample)", 32, 250_000, 350_000, "ورودیهٔ بازیکنان تهران (نمونه)", "ورودیهٔ بلیتز آزاد (نمونه)")],
      dorms: [],
      files: sampleFiles("poster-blitz-sample.png", "schedule-sample.txt", [{ role: "PRIZES", asset: "prizes-sample.pdf" }]),
      results: [
        { rank: 1, playerName: "پویا نمایشی (نمونه / sample)", score: 8 },
        { rank: 2, playerName: "مهسا آزمونی (نمونه / sample)", score: 7.5 },
        { rank: 3, playerName: "آرش نمونه (نمونه / sample)", score: 7 },
        { rank: 4, playerName: "تارا ساختگی (نمونه / sample)", score: 6.5 },
        { rank: 5, playerName: "سینا فرضی (نمونه / sample)", score: 6 },
      ],
    },
    {
      slug: "past-online-blitz-autumn-sample",
      organizerSlug: "pars-sample",
      titleFa: "بلیتز آنلاین پاییزی (نمونه)",
      titleEn: "Autumn Online Blitz (sample)",
      descriptionFa:
        "رویداد بلیتز آنلاین برگزارشده با نه دور، نتایج نهایی و اسناد نمونه.",
      descriptionEn:
        "A completed nine-round online blitz event with final standings and sample documents.",
      mode: "ONLINE",
      timeControl: "BLITZ",
      cityKey: null,
      venueText: null,
      startDay: -8,
      startHour: 18,
      endDay: -8,
      endHour: 21,
      registrationOpenDay: -20,
      registrationCloseDay: -9,
      registrationCloseHour: 23,
      chessResultsUrl: "https://chess-results.com/tnr000013.aspx?lan=1",
      requiredFields: [],
      sections: [
        {
          nameFa: "بلیتز آزاد (نمونه)",
          nameEn: "Open Blitz (sample)",
          capacity: 64,
          feeRules: [
            {
              labelFa: "ورودیهٔ بلیتز آنلاین (نمونه)",
              labelEn: "Online blitz entry fee (sample)",
              amountToman: 200_000,
              priority: 1,
              isDefault: true,
            },
          ],
        },
      ],
      dorms: [],
      files: sampleFiles("poster-online-sample.png", "schedule-online-sample.txt", [{ role: "OTHER", asset: "notes-sample.txt" }]),
      results: [
        { rank: 1, playerName: "نیما آزمونی (نمونه / sample)", score: 8.5 },
        { rank: 2, playerName: "هستی نمایشی (نمونه / sample)", score: 8 },
        { rank: 3, playerName: "امیر نمونه (نمونه / sample)", score: 7.5 },
        { rank: 4, playerName: "رویا ساختگی (نمونه / sample)", score: 7 },
      ],
    },
  ];
}

// ---------------------------------------------------------------------------
// Capacity fillers: disabled login accounts whose confirmed registrations
// make the seeded seats-left values and the full section realistic.
// ---------------------------------------------------------------------------
type SeedRegistration = {
  fillerNumber: number;
  tournamentSlug: string;
  sectionNameFa: string;
  dormNameFa?: string;
};

const SEED_REGISTRATIONS: SeedRegistration[] = [
  // Tehran Classical Championship: women's table full, open table partly filled.
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((fillerNumber) => ({
    fillerNumber,
    tournamentSlug: "tehran-classical-championship-sample",
    sectionNameFa: "بانوان (نمونه)",
    ...(fillerNumber === 1 ? { dormNameFa: "اتاق خصوصی (نمونه)" } : {}),
  })),
  ...[9, 10, 11, 12].map((fillerNumber) => ({
    fillerNumber,
    tournamentSlug: "tehran-classical-championship-sample",
    sectionNameFa: "آزاد (نمونه)",
  })),
  // Isfahan Rapid Cup: all 12 seats confirmed, so the whole tournament is full.
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((fillerNumber) => ({
    fillerNumber,
    tournamentSlug: "isfahan-rapid-cup-sample",
    sectionNameFa: "آزاد (نمونه)",
  })),
  // Online blitz: a few seats taken.
  { fillerNumber: 1, tournamentSlug: "online-blitz-spring-sample", sectionNameFa: "بلیتز آزاد (نمونه)" },
  { fillerNumber: 9, tournamentSlug: "online-blitz-spring-sample", sectionNameFa: "بلیتز آزاد (نمونه)" },
  { fillerNumber: 10, tournamentSlug: "online-blitz-spring-sample", sectionNameFa: "بلیتز آزاد (نمونه)" },
  // Tabriz Open Blitz.
  { fillerNumber: 11, tournamentSlug: "tabriz-blitz-open-sample", sectionNameFa: "بلیتز آزاد (نمونه)" },
  { fillerNumber: 12, tournamentSlug: "tabriz-blitz-open-sample", sectionNameFa: "بلیتز آزاد (نمونه)" },
  // Rasht Classical League: open seats plus one shared dormitory bed.
  {
    fillerNumber: 11,
    tournamentSlug: "rasht-classical-league-sample",
    sectionNameFa: "آزاد (نمونه)",
    dormNameFa: "خوابگاه مشترک (نمونه)",
  },
  { fillerNumber: 12, tournamentSlug: "rasht-classical-league-sample", sectionNameFa: "آزاد (نمونه)" },
  // Past events keep plausible attendance numbers in their archives.
  ...[1, 2, 3, 4].map((fillerNumber) => ({
    fillerNumber,
    tournamentSlug: "past-isfahan-classical-sample",
    sectionNameFa: "آزاد (نمونه)",
  })),
  ...[5, 6, 7, 8].map((fillerNumber) => ({
    fillerNumber,
    tournamentSlug: "past-tehran-blitz-sample",
    sectionNameFa: "بلیتز آزاد (نمونه)",
  })),
  ...[9, 10, 11, 12].map((fillerNumber) => ({
    fillerNumber,
    tournamentSlug: "past-online-blitz-autumn-sample",
    sectionNameFa: "بلیتز آزاد (نمونه)",
  })),
];

function fillerUsername(fillerNumber: number): string {
  return `${FILLER_USERNAME_PREFIX}${String(fillerNumber).padStart(2, "0")}`;
}

// Deterministic featured strip items for upcoming, non-full sample tournaments.
const FEATURED_SEEDS = [
  {
    id: "seed-featured-tehran-classical",
    tournamentSlug: "tehran-classical-championship-sample",
    kind: "FEATURED" as const,
  },
  {
    id: "seed-featured-tabriz-blitz",
    tournamentSlug: "tabriz-blitz-open-sample",
    kind: "PROMOTED" as const,
  },
  {
    id: "seed-featured-online-rapid",
    tournamentSlug: "online-rapid-weekly-sample",
    kind: "TOP_LEVEL" as const,
  },
];

type SeedBlogPost = {
  slug: string;
  titleFa: string;
  titleEn: string;
  excerpt: string;
  bodyFa: string;
  bodyEn: string;
  category: "NEWS" | "ANNOUNCEMENTS";
  coverAsset: string;
  publishedOffsetDays: number;
};

const BLOG_SEEDS: SeedBlogPost[] = [
  {
    slug: "sample-spring-classical-announcement",
    titleFa: "اطلاعیهٔ قهرمانی فکری تهران (نمونه)",
    titleEn: "Tehran Classical Championship announcement (sample)",
    excerpt:
      "ثبت‌نام قهرمانی فکری تهران در جدول‌های آزاد، بانوان و نوجوانان باز است. همهٔ جزئیات این مطلب نمونه است.",
    bodyFa: `## دربارهٔ رویداد

قهرمانی فکری تهران در سه جدول **آزاد**، **بانوان** و **نوجوانان زیر ۱۴ سال** برگزار می‌شود.

- ثبت‌نام تا پیش از آغاز مسابقه از صفحهٔ رویداد انجام می‌شود.
- خوابگاه‌های اقامتی با ظرفیت محدود در دسترس است.
- همهٔ نام‌ها، ساعت‌ها و مبلغ‌ها در این مطلب نمونه‌اند.

> پیش از ثبت‌نام، آیین‌نامهٔ مسابقه را در صفحهٔ رویداد بخوانید.

جزئیات کامل در صفحهٔ مسابقه در دسترس است.`,
    bodyEn: `## About the event

The Tehran Classical Championship runs three sections: **Open**, **Women** and **Juniors under 14**.

- Registration is available on the tournament page until the event starts.
- On-site dormitory rooms are available in limited numbers.
- All names, times and amounts in this post are sample content.

> Read the regulations on the tournament page before registering.

Full details are available on the tournament page.`,
    category: "ANNOUNCEMENTS",
    coverAsset: "poster-classical-sample.png",
    publishedOffsetDays: -3,
  },
  {
    slug: "sample-weekly-online-rapid-news",
    titleFa: "رپید آنلاین هفتگی؛ شروع دور تازه (نمونه)",
    titleEn: "Weekly online rapid: a new season (sample)",
    excerpt:
      "دور تازهٔ رپید آنلاین هفتگی با ورودیهٔ کم و جدول آزاد برگزار می‌شود. این مطلب نمونه است.",
    bodyFa: `## دور تازهٔ رپید آنلاین

مسابقهٔ **رپید آنلاین هفتگی** برای بازیکنان تازه‌کار و باتجربه در یک جدول آزاد برگزار می‌شود.

1. ثبت‌نام از صفحهٔ مسابقه انجام می‌شود.
2. مسابقه ساعت ۱۸ به وقت تهران آغاز می‌شود.
3. نتایج پس از پایان مسابقه در همان صفحه اعلام می‌شود.

این مطلب و همهٔ جزئیات آن نمونه است.`,
    bodyEn: `## A new online rapid season

The **Weekly Online Rapid** welcomes new and experienced players in a single open section.

1. Register from the tournament page.
2. The event starts at 18:00 Tehran time.
3. Results are posted on the same page after the event.

This post and all its details are sample content.`,
    category: "NEWS",
    coverAsset: "poster-rapid-sample.png",
    publishedOffsetDays: -1,
  },
];

// ---------------------------------------------------------------------------
// Date helpers (relative to seed time, in Tehran local time)
// ---------------------------------------------------------------------------
const tehranDateParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function tehranDateIso(date: Date): string {
  const parts = Object.fromEntries(tehranDateParts.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function tehranDateTime(now: Date, offsetDays: number, hour: number, minute = 0): Date {
  const shifted = new Date(now.getTime() + offsetDays * 86_400_000);
  return new Date(`${tehranDateIso(shifted)}T${pad2(hour)}:${pad2(minute)}:00.000+03:30`);
}

function tournamentDates(spec: SeedTournament, now: Date) {
  return {
    startsAt: tehranDateTime(now, spec.startDay, spec.startHour, spec.startMinute ?? 0),
    endsAt: tehranDateTime(now, spec.endDay, spec.endHour, spec.endMinute ?? 0),
    registrationOpensAt: tehranDateTime(now, spec.registrationOpenDay, 0),
    registrationClosesAt: tehranDateTime(now, spec.registrationCloseDay, spec.registrationCloseHour ?? 23, 59),
  };
}

// ---------------------------------------------------------------------------

/** Runs the full idempotent seed. Exported so the demo reset can reuse it. */
export async function runSeed(): Promise<void> {
  assertSeedData(seedData);
  const prisma = new PrismaClient();
  const storage = createStorageProvider(process.env);
  const now = new Date();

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
      passwordOverride?: string,
    ) {
      const userPasswordHash = passwordOverride ?? passwordHash;
      return prisma.user.upsert({
        where: { username },
        create: {
          username,
          passwordHash: userPasswordHash,
          role,
          phone: contact.phone ?? null,
          email: contact.email ?? null,
          profile: { create: {} },
        },
        update: {
          passwordHash: userPasswordHash,
          role,
          phone: contact.phone ?? null,
          email: contact.email ?? null,
        },
        select: { id: true },
      });
    }

    const admin = await upsertUser(DEMO_ADMIN_USERNAME, "ADMIN", { phone: "09120000001" });
    const player = await upsertUser(DEMO_PLAYER_USERNAME, "PLAYER", { email: "player@example.com" });

    // Organizers: one demo account per organizer profile, shared demo password.
    const organizerRows = new Map<string, { id: string; userId: string }>();
    for (const organizer of ORGANIZERS) {
      const user = await upsertUser(organizer.username, "ORGANIZER", { phone: organizer.phone });
      const row = await prisma.organizer.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          slug: organizer.slug,
          nameFa: organizer.nameFa,
          nameEn: organizer.nameEn,
          bio: organizer.bio,
          contactPhone: organizer.phone,
          contactTelegram: organizer.telegram,
          defaultCommissionPercent: 10,
        },
        update: {
          slug: organizer.slug,
          nameFa: organizer.nameFa,
          nameEn: organizer.nameEn,
          bio: organizer.bio,
          contactPhone: organizer.phone,
          contactTelegram: organizer.telegram,
          defaultCommissionPercent: 10,
        },
        select: { id: true, userId: true, logoFileId: true },
      });
      organizerRows.set(organizer.slug, { id: row.id, userId: row.userId });
    }

    // Keep the admin and organizer profiles empty if missing; never overwrite edits.
    for (const organizer of organizerRows.values()) {
      await prisma.profile.upsert({
        where: { userId: organizer.userId },
        create: { userId: organizer.userId },
        update: {},
      });
    }
    await prisma.profile.upsert({ where: { userId: admin.id }, create: { userId: admin.id }, update: {} });

    // Restore the player's starting balance on every demo reset.
    await prisma.wallet.upsert({
      where: { userId: player.id },
      create: { userId: player.id, balanceToman: 2_000_000 },
      update: { balanceToman: 2_000_000 },
    });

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

    // Filler players cannot log in (invalid hash); they only fill demo seats.
    const fillerUserIds = new Map<number, string>();
    for (let index = 1; index <= FILLER_COUNT; index += 1) {
      const female = index <= 8;
      const filler = await upsertUser(fillerUsername(index), "PLAYER", {}, "!");
      fillerUserIds.set(index, filler.id);
      await prisma.profile.upsert({
        where: { userId: filler.id },
        create: {
          userId: filler.id,
          firstName: "Sample",
          lastName: `Filler ${pad2(index)} (sample)`,
          gender: female ? "FEMALE" : "MALE",
          birthDate: new Date(female ? "1995-03-10T00:00:00.000Z" : "1990-08-20T00:00:00.000Z"),
          provinceId: tehranProvinceId,
          cityId: tehranCityId,
          federationCode: `FILLER-${pad2(index)}`,
        },
        update: {},
      });
    }

    // Organizer logos are uploaded through the selected StorageProvider.
    for (const organizer of ORGANIZERS) {
      const organizerRow = organizerRows.get(organizer.slug);
      if (!organizerRow) throw new Error(`Organizer ${organizer.slug} was not created`);
      const existing = await prisma.organizer.findUnique({
        where: { id: organizerRow.id },
        select: { logoFileId: true, logoFile: { select: { id: true, path: true } } },
      });
      const uploaded = await uploadSeedAsset(storage, organizer.logo);
      if (existing?.logoFile) {
        await removeOldObject(storage, existing.logoFile.path, uploaded.path);
        await prisma.storedFile.update({
          where: { id: existing.logoFile.id },
          data: {
            kind: "ORGANIZER_LOGO",
            originalName: uploaded.asset.originalName,
            mime: uploaded.asset.mime,
            size: uploaded.asset.size,
            path: uploaded.path,
          },
        });
      } else {
        const stored = await prisma.storedFile.create({
          data: {
            kind: "ORGANIZER_LOGO",
            originalName: uploaded.asset.originalName,
            mime: uploaded.asset.mime,
            size: uploaded.asset.size,
            path: uploaded.path,
          },
          select: { id: true },
        });
        await prisma.organizer.update({ where: { id: organizerRow.id }, data: { logoFileId: stored.id } });
      }
    }

    const specs = tournamentSpecs();
    const sectionIndex = new Map<string, { sectionId: string; defaultFeeRuleId: string; defaultAmountToman: number }>();
    const dormIndex = new Map<string, { dormId: string; priceToman: number }>();

    async function upsertTournament(spec: SeedTournament): Promise<string> {
      const organizerRow = organizerRows.get(spec.organizerSlug);
      if (!organizerRow) throw new Error(`Unknown seed organizer ${spec.organizerSlug}`);
      const cityId = spec.cityKey ? cityIds.get(spec.cityKey) : null;
      if (spec.cityKey && !cityId) throw new Error(`Unknown seed city ${spec.cityKey}`);
      const dates = tournamentDates(spec, now);
      const data = {
        organizerId: organizerRow.id,
        titleFa: spec.titleFa,
        titleEn: spec.titleEn,
        descriptionFa: spec.descriptionFa,
        descriptionEn: spec.descriptionEn,
        mode: spec.mode,
        timeControl: spec.timeControl,
        cityId: cityId ?? null,
        venueText: spec.venueText,
        ...dates,
        status: "PUBLISHED" as const,
        chessResultsUrl: spec.chessResultsUrl,
        commissionPercentOverride: null,
        requiredFields: spec.requiredFields,
        womenOnly: spec.womenOnly ?? false,
        seniorsMinAge: spec.seniorsMinAge ?? null,
        maxAge: spec.maxAge ?? null,
        ratingMin: spec.ratingMin ?? null,
        ratingMax: spec.ratingMax ?? null,
      };
      const row = await prisma.tournament.upsert({
        where: { slug: spec.slug },
        create: { slug: spec.slug, ...data },
        update: data,
        select: { id: true },
      });

      for (const section of spec.sections) {
        const sectionData = {
          capacity: section.capacity,
          womenOnly: section.womenOnly ?? false,
          seniorsMinAge: section.seniorsMinAge ?? null,
          maxAge: section.maxAge ?? null,
          ratingMin: section.ratingMin ?? null,
          ratingMax: section.ratingMax ?? null,
        };
        const sectionRow = await prisma.tournamentSection.upsert({
          where: { tournamentId_nameFa: { tournamentId: row.id, nameFa: section.nameFa } },
          create: {
            tournamentId: row.id,
            nameFa: section.nameFa,
            nameEn: section.nameEn,
            ...sectionData,
          },
          update: { nameEn: section.nameEn, ...sectionData },
          select: { id: true },
        });

        let defaultFeeRuleId: string | null = null;
        let defaultAmountToman = 0;
        for (const rule of section.feeRules) {
          const ruleData = {
            labelFa: rule.labelFa,
            labelEn: rule.labelEn,
            amountToman: rule.amountToman,
            hostCityOnly: rule.hostCityOnly ?? false,
            gender: rule.gender ?? null,
            maxAge: rule.maxAge ?? null,
            minAge: rule.minAge ?? null,
            isDefault: rule.isDefault,
          };
          const ruleRow = await prisma.feeRule.upsert({
            where: { sectionId_priority: { sectionId: sectionRow.id, priority: rule.priority } },
            create: { sectionId: sectionRow.id, priority: rule.priority, ...ruleData },
            update: ruleData,
            select: { id: true, amountToman: true, isDefault: true },
          });
          if (ruleRow.isDefault) {
            defaultFeeRuleId = ruleRow.id;
            defaultAmountToman = ruleRow.amountToman;
          }
        }
        if (!defaultFeeRuleId) {
          throw new Error(`Section ${spec.slug}/${section.nameFa} has no default fee rule`);
        }
        sectionIndex.set(`${spec.slug}/${section.nameFa}`, {
          sectionId: sectionRow.id,
          defaultFeeRuleId,
          defaultAmountToman,
        });
      }

      for (const dorm of spec.dorms) {
        const dormData = {
          nameEn: dorm.nameEn,
          priceToman: dorm.priceToman,
          capacity: dorm.capacity,
          descriptionFa: dorm.descriptionFa,
        };
        const dormRow = await prisma.dormType.upsert({
          where: { tournamentId_nameFa: { tournamentId: row.id, nameFa: dorm.nameFa } },
          create: { tournamentId: row.id, nameFa: dorm.nameFa, ...dormData },
          update: dormData,
          select: { id: true },
        });
        dormIndex.set(`${spec.slug}/${dorm.nameFa}`, { dormId: dormRow.id, priceToman: dorm.priceToman });
      }

      await upsertTournamentFiles(row.id, spec);
      await replaceTournamentResults(row.id, spec.results);
      return row.id;
    }

    async function upsertTournamentFiles(tournamentId: string, spec: SeedTournament): Promise<void> {
      for (const fileSpec of spec.files) {
        const existing = await prisma.tournamentFile.findFirst({
          where: { tournamentId, role: fileSpec.role },
          select: { id: true, fileId: true, file: { select: { id: true, path: true } } },
        });
        const uploaded = await uploadSeedAsset(storage, fileSpec.asset);
        if (existing) {
          await removeOldObject(storage, existing.file.path, uploaded.path);
          await prisma.storedFile.update({
            where: { id: existing.fileId },
            data: {
              kind: "TOURNAMENT_FILE",
              originalName: uploaded.asset.originalName,
              mime: uploaded.asset.mime,
              size: uploaded.asset.size,
              path: uploaded.path,
            },
          });
        } else {
          const stored = await prisma.storedFile.create({
            data: {
              kind: "TOURNAMENT_FILE",
              originalName: uploaded.asset.originalName,
              mime: uploaded.asset.mime,
              size: uploaded.asset.size,
              path: uploaded.path,
            },
            select: { id: true },
          });
          await prisma.tournamentFile.create({
            data: { tournamentId, fileId: stored.id, role: fileSpec.role },
          });
        }
      }
    }

    async function replaceTournamentResults(tournamentId: string, results: SeedResult[]): Promise<void> {
      await prisma.tournamentResult.deleteMany({ where: { tournamentId } });
      for (const result of results) {
        await prisma.tournamentResult.create({
          data: { tournamentId, rank: result.rank, playerName: result.playerName, score: result.score },
        });
      }
    }

    const tournamentIds = new Map<string, string>();
    for (const spec of specs) {
      tournamentIds.set(spec.slug, await upsertTournament(spec));
    }

    // Replace filler registrations so the seeded seat counts stay stable.
    await prisma.registration.deleteMany({
      where: { user: { username: { startsWith: FILLER_USERNAME_PREFIX } } },
    });

    let registrationCount = 0;
    for (const registration of SEED_REGISTRATIONS) {
      const tournamentId = tournamentIds.get(registration.tournamentSlug);
      const userId = fillerUserIds.get(registration.fillerNumber);
      const section = sectionIndex.get(`${registration.tournamentSlug}/${registration.sectionNameFa}`);
      if (!tournamentId || !userId || !section) {
        throw new Error(`Invalid seed registration for ${registration.tournamentSlug}/${registration.sectionNameFa}`);
      }
      const dorm = registration.dormNameFa
        ? dormIndex.get(`${registration.tournamentSlug}/${registration.dormNameFa}`)
        : undefined;
      if (registration.dormNameFa && !dorm) {
        throw new Error(`Invalid seed dormitory ${registration.dormNameFa} for ${registration.tournamentSlug}`);
      }
      const dormFeeToman = dorm?.priceToman ?? 0;
      const createdRegistration = await prisma.registration.create({
        data: {
          userId,
          tournamentId,
          sectionId: section.sectionId,
          dormTypeId: dorm?.dormId ?? null,
          status: "CONFIRMED" satisfies RegistrationStatus,
          reservedUntil: null,
          formSnapshot: {
            seed: true,
            sample: true,
            section: registration.sectionNameFa,
            dormType: registration.dormNameFa ?? null,
          } satisfies Prisma.InputJsonValue,
          feeRuleId: section.defaultFeeRuleId,
          entryFeeToman: section.defaultAmountToman,
          dormFeeToman,
          totalToman: section.defaultAmountToman + dormFeeToman,
          nationalIdConsent: false,
          paymentMethod: null,
        },
        select: { id: true },
      });
      // Ledger entry for the admin money report: 10% commission on the entry
      // fee only (all seeded tournaments use the 10% organizer default).
      const commissionPercent = 10;
      const commissionToman = Math.floor((section.defaultAmountToman * commissionPercent) / 100);
      await prisma.ledgerEntry.create({
        data: {
          registrationId: createdRegistration.id,
          grossToman: section.defaultAmountToman,
          commissionPercent,
          commissionToman,
          organizerShareToman: section.defaultAmountToman - commissionToman,
        },
      });
      registrationCount += 1;
    }

    // Featured strip items with active display windows for upcoming events.
    const featuredStartsAt = new Date(now.getTime() - 86_400_000);
    const featuredEndsAt = new Date(now.getTime() + 60 * 86_400_000);
    for (const [index, featured] of FEATURED_SEEDS.entries()) {
      const tournamentId = tournamentIds.get(featured.tournamentSlug);
      if (!tournamentId) throw new Error(`Unknown featured tournament ${featured.tournamentSlug}`);
      const data = {
        tournamentId,
        kind: featured.kind,
        startsAt: featuredStartsAt,
        endsAt: featuredEndsAt,
        sortOrder: index,
      };
      await prisma.featuredItem.upsert({
        where: { id: featured.id },
        create: { id: featured.id, ...data },
        update: data,
      });
    }

    // Sample blog posts with covers uploaded through the selected StorageProvider.
    for (const blog of BLOG_SEEDS) {
      const existing = await prisma.blogPost.findUnique({
        where: { slug: blog.slug },
        select: { id: true, coverFileId: true, coverFile: { select: { id: true, path: true } } },
      });
      const uploaded = await uploadSeedAsset(storage, blog.coverAsset);
      let coverFileId: string;
      if (existing?.coverFile) {
        await removeOldObject(storage, existing.coverFile.path, uploaded.path);
        await prisma.storedFile.update({
          where: { id: existing.coverFile.id },
          data: {
            kind: "BLOG_COVER",
            originalName: uploaded.asset.originalName,
            mime: uploaded.asset.mime,
            size: uploaded.asset.size,
            path: uploaded.path,
          },
        });
        coverFileId = existing.coverFile.id;
      } else {
        const stored = await prisma.storedFile.create({
          data: {
            kind: "BLOG_COVER",
            originalName: uploaded.asset.originalName,
            mime: uploaded.asset.mime,
            size: uploaded.asset.size,
            path: uploaded.path,
          },
          select: { id: true },
        });
        coverFileId = stored.id;
      }
      const blogData = {
        titleFa: blog.titleFa,
        titleEn: blog.titleEn,
        excerpt: blog.excerpt,
        bodyFa: blog.bodyFa,
        bodyEn: blog.bodyEn,
        coverFileId,
        category: blog.category,
        status: "PUBLISHED" as const,
        publishedAt: tehranDateTime(now, blog.publishedOffsetDays, 10, 0),
      };
      if (existing) {
        await prisma.blogPost.update({ where: { id: existing.id }, data: blogData });
      } else {
        await prisma.blogPost.create({ data: { slug: blog.slug, ...blogData } });
      }
    }

    // Daily chess puzzles: the sample PGN has five simple puzzles, scheduled
    // on consecutive Tehran days starting at the next midnight.
    const puzzlePgn = readFileSync(path.join(assetsDir, "daily-puzzles-sample.pgn"), "utf8");
    const puzzleReport = parsePuzzlePgn(puzzlePgn);
    if (puzzleReport.accepted.length !== 5 || puzzleReport.rejected.length !== 0) {
      throw new Error(
        `Expected 5 valid sample puzzles, got ${puzzleReport.accepted.length} accepted and ${puzzleReport.rejected.length} rejected`,
      );
    }
    const puzzleWindows = computePuzzleImportWindows(
      puzzleReport.accepted.length,
      nextTehranMidnight(now),
      1,
      "DAYS",
    );
    for (const [index, puzzle] of puzzleReport.accepted.entries()) {
      const window = puzzleWindows[index]!;
      const puzzleData = {
        title: puzzle.title,
        startFen: puzzle.startFen,
        solutionMoves: puzzle.solutionMoves,
        sortOrder: index,
        activeFrom: window.activeFrom,
        activeUntil: window.activeUntil,
      };
      const id = `seed-puzzle-${index + 1}`;
      await prisma.puzzle.upsert({
        where: { id },
        create: { id, ...puzzleData },
        update: puzzleData,
      });
    }

    const counts = await Promise.all([
      prisma.province.count(),
      prisma.city.count(),
      prisma.user.count(),
      prisma.organizer.count(),
      prisma.tournament.count(),
      prisma.tournamentSection.count(),
      prisma.feeRule.count(),
      prisma.dormType.count(),
      prisma.storedFile.count(),
      prisma.tournamentFile.count(),
      prisma.registration.count(),
      prisma.tournamentResult.count(),
      prisma.featuredItem.count(),
      prisma.blogPost.count(),
      prisma.puzzle.count(),
    ]);

    console.log(
      `Seed complete: ${seedData.provinces.length} provinces (${counts[0]} in DB), ${cityCount} cities (${counts[1]} in DB), ` +
        `${counts[2]} users, ${counts[3]} organizers, ${counts[4]} tournaments, ${counts[5]} sections, ${counts[6]} fee rules, ` +
        `${counts[7]} dorm types, ${counts[8]} stored files (${counts[9]} tournament files), ${counts[10]} registrations ` +
        `(${registrationCount} seeded filler registrations), ${counts[11]} results, ${counts[12]} featured items, ` +
        `${counts[13]} blog posts, ${counts[14]} puzzles.`,
    );
    console.log("Storage provider: " + storage.name + " (seed assets uploaded through StorageProvider)");
    console.log(
      "Demo accounts (shared password: " + DEMO_PASSWORD + "): admin_demo, organizer_demo, organizer_ala, organizer_pars, player_demo",
    );
    console.log("Filler users filler_player_01..12 cannot log in; they only fill demo capacity.");
  } finally {
    await prisma.$disconnect();
  }
}

const isSeedMain =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isSeedMain) {
  runSeed().catch((error: unknown) => {
    console.error("Seed failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
