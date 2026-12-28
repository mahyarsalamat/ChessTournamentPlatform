import type { Prisma, TimeControl, TournamentMode, TournamentFileRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { safeHttpUrl, telegramUrl } from "@/lib/files";
import { decodeTextFile } from "@/lib/uploads";
import { getStorageProvider, type StorageProvider } from "@/providers/storage";
import {
  audienceLabels,
  registrationState,
  sectionAudienceLabels,
  type AudienceFlagFields,
  type AudienceLabel,
  type RegistrationState,
} from "./audience";
import {
  activeRegistrationWhere,
  seatsLeft,
  seatsSummary,
  totalSeatsSummary,
  type SeatsSummary,
} from "./capacity";
import { lowestDefaultFee } from "./fees";
import { isTextMime, sortTournamentFiles } from "./files";
import { orderByFromQuery, buildTournamentListWhere, restrictToTournamentIds } from "./query";
import {
  TOURNAMENT_PAGE_SIZE,
  type ModeValue,
  type TimeControlValue,
  type TournamentListQuery,
} from "./schemas";

const MODE_FROM_PRISMA: Record<TournamentMode, ModeValue> = { ONLINE: "online", IN_PERSON: "in_person" };
const TIME_CONTROL_FROM_PRISMA: Record<TimeControl, TimeControlValue> = {
  CLASSICAL: "classical",
  RAPID: "rapid",
  BLITZ: "blitz",
};

function cardSelect(now: Date) {
  const activeWhere = activeRegistrationWhere(now);
  return {
    id: true,
    slug: true,
    titleFa: true,
    titleEn: true,
    mode: true,
    timeControl: true,
    startsAt: true,
    endsAt: true,
    womenOnly: true,
    seniorsMinAge: true,
    maxAge: true,
    ratingMin: true,
    ratingMax: true,
    city: {
      select: {
        nameFa: true,
        nameEn: true,
        province: { select: { nameFa: true, nameEn: true } },
      },
    },
    sections: {
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        capacity: true,
        womenOnly: true,
        seniorsMinAge: true,
        maxAge: true,
        ratingMin: true,
        ratingMax: true,
        feeRules: {
          orderBy: [{ priority: "asc" }],
          select: { amountToman: true, isDefault: true },
        },
        _count: { select: { registrations: { where: activeWhere } } },
      },
    },
  } satisfies Prisma.TournamentSelect;
}

type CardRow = Prisma.TournamentGetPayload<{ select: ReturnType<typeof cardSelect> }>;

export type LocalizedCity = {
  nameFa: string;
  nameEn: string;
  provinceNameFa: string;
  provinceNameEn: string;
};

export type TournamentCardData = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  mode: ModeValue;
  timeControl: TimeControlValue;
  startsAt: Date;
  endsAt: Date;
  city: LocalizedCity | null;
  lowestFeeToman: number | null;
  seats: SeatsSummary;
  audience: AudienceLabel[];
  isPast: boolean;
};

function toCardData(row: CardRow, now: Date): TournamentCardData {
  const sections = row.sections.map((section) => ({
    ...section,
    activeCount: section._count.registrations,
  }));
  const flagFields: AudienceFlagFields[] = sections.map((section) => ({
    womenOnly: section.womenOnly,
    seniorsMinAge: section.seniorsMinAge,
    maxAge: section.maxAge,
    ratingMin: section.ratingMin,
    ratingMax: section.ratingMax,
  }));

  return {
    id: row.id,
    slug: row.slug,
    titleFa: row.titleFa,
    titleEn: row.titleEn,
    mode: MODE_FROM_PRISMA[row.mode],
    timeControl: TIME_CONTROL_FROM_PRISMA[row.timeControl],
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    city: row.city
      ? {
          nameFa: row.city.nameFa,
          nameEn: row.city.nameEn,
          provinceNameFa: row.city.province.nameFa,
          provinceNameEn: row.city.province.nameEn,
        }
      : null,
    lowestFeeToman: lowestDefaultFee(sections),
    seats: totalSeatsSummary(
      sections.map((section) => ({ capacity: section.capacity, activeCount: section.activeCount })),
    ),
    audience: audienceLabels(
      {
        womenOnly: row.womenOnly,
        seniorsMinAge: row.seniorsMinAge,
        maxAge: row.maxAge,
        ratingMin: row.ratingMin,
        ratingMax: row.ratingMax,
      },
      flagFields,
    ),
    isPast: row.endsAt.getTime() < now.getTime(),
  };
}

export type TournamentListResult = {
  items: TournamentCardData[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

/**
 * Resolves which published tournaments exactly matching `where` still have at
 * least one free seat. Uses two bounded queries plus a registration group-by,
 * never a query per tournament.
 */
async function findTournamentIdsWithFreeSeats(where: Prisma.TournamentWhereInput, now: Date): Promise<string[]> {
  const candidates = await prisma.tournament.findMany({
    where,
    select: {
      id: true,
      sections: { select: { id: true, capacity: true } },
    },
  });
  const sectionIds = candidates.flatMap((candidate) => candidate.sections.map((section) => section.id));
  if (sectionIds.length === 0) return [];

  const grouped = await prisma.registration.groupBy({
    by: ["sectionId"],
    where: {
      AND: [activeRegistrationWhere(now), { sectionId: { in: sectionIds } }],
    },
    _count: { _all: true },
  });
  const activeBySection = new Map<string, number>();
  for (const group of grouped) {
    if (group.sectionId) activeBySection.set(group.sectionId, group._count._all);
  }

  return candidates
    .filter((candidate) =>
      candidate.sections.some((section) => seatsLeft(section.capacity, activeBySection.get(section.id) ?? 0) > 0),
    )
    .map((candidate) => candidate.id);
}

export async function listTournaments(
  query: TournamentListQuery,
  now: Date = new Date(),
): Promise<TournamentListResult> {
  const baseWhere = buildTournamentListWhere(query, now);
  const where = query.onlyWithFreeSeats
    ? restrictToTournamentIds(baseWhere, await findTournamentIdsWithFreeSeats(baseWhere, now))
    : baseWhere;

  const total = await prisma.tournament.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / TOURNAMENT_PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page), totalPages);

  const rows = total === 0
    ? []
    : await prisma.tournament.findMany({
        where,
        orderBy: orderByFromQuery(query),
        skip: (page - 1) * TOURNAMENT_PAGE_SIZE,
        take: TOURNAMENT_PAGE_SIZE,
        select: cardSelect(now),
      });

  return {
    items: rows.map((row) => toCardData(row, now)),
    total,
    page,
    pageSize: TOURNAMENT_PAGE_SIZE,
    totalPages,
  };
}

export type TournamentFeeRuleData = {
  id: string;
  labelFa: string;
  labelEn: string | null;
  amountToman: number;
  priority: number;
  isDefault: boolean;
  hostCityOnly: boolean;
};

export type TournamentSectionData = {
  id: string;
  nameFa: string;
  nameEn: string | null;
  seats: SeatsSummary;
  eligibility: AudienceLabel[];
  feeRules: TournamentFeeRuleData[];
};

export type DormTypeData = {
  id: string;
  nameFa: string;
  nameEn: string | null;
  priceToman: number;
  descriptionFa: string | null;
  seats: SeatsSummary;
};

export type TournamentFileData = {
  id: string;
  role: TournamentFileRole;
  originalName: string;
  mime: string;
  size: number;
  text: string | null;
};

export type TournamentResultData = {
  rank: number;
  playerName: string;
  score: number;
};

export type OrganizerSummary = {
  slug: string;
  nameFa: string;
  nameEn: string | null;
  bio: string | null;
  contactPhone: string | null;
  contactTelegram: string | null;
  telegramUrl: string | null;
  logo: { id: string; originalName: string } | null;
};

export type TournamentDetailData = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  mode: ModeValue;
  timeControl: TimeControlValue;
  city: LocalizedCity | null;
  venueText: string | null;
  startsAt: Date;
  endsAt: Date;
  registrationOpensAt: Date;
  registrationClosesAt: Date;
  chessResultsUrl: string | null;
  requiredFields: string[];
  audience: AudienceLabel[];
  seats: SeatsSummary;
  registration: RegistrationState;
  isPast: boolean;
  sections: TournamentSectionData[];
  dorms: DormTypeData[];
  files: TournamentFileData[];
  results: TournamentResultData[];
  organizer: OrganizerSummary;
};

function detailSelect(now: Date) {
  const activeWhere = activeRegistrationWhere(now);
  return {
    id: true,
    slug: true,
    titleFa: true,
    titleEn: true,
    descriptionFa: true,
    descriptionEn: true,
    mode: true,
    timeControl: true,
    venueText: true,
    startsAt: true,
    endsAt: true,
    registrationOpensAt: true,
    registrationClosesAt: true,
    chessResultsUrl: true,
    requiredFields: true,
    womenOnly: true,
    seniorsMinAge: true,
    maxAge: true,
    ratingMin: true,
    ratingMax: true,
    city: {
      select: {
        nameFa: true,
        nameEn: true,
        province: { select: { nameFa: true, nameEn: true } },
      },
    },
    organizer: {
      select: {
        slug: true,
        nameFa: true,
        nameEn: true,
        bio: true,
        contactPhone: true,
        contactTelegram: true,
        logoFile: { select: { id: true, originalName: true } },
      },
    },
    sections: {
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        nameFa: true,
        nameEn: true,
        capacity: true,
        womenOnly: true,
        seniorsMinAge: true,
        maxAge: true,
        ratingMin: true,
        ratingMax: true,
        feeRules: {
          orderBy: [{ priority: "asc" }],
          select: {
            id: true,
            labelFa: true,
            labelEn: true,
            amountToman: true,
            priority: true,
            isDefault: true,
            hostCityOnly: true,
          },
        },
        _count: { select: { registrations: { where: activeWhere } } },
      },
    },
    dormTypes: {
      orderBy: [{ priceToman: "asc" }, { id: "asc" }],
      select: {
        id: true,
        nameFa: true,
        nameEn: true,
        priceToman: true,
        capacity: true,
        descriptionFa: true,
        _count: { select: { registrations: { where: activeWhere } } },
      },
    },
    files: {
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        role: true,
        createdAt: true,
        file: { select: { id: true, originalName: true, mime: true, size: true, path: true } },
      },
    },
    results: {
      orderBy: [{ rank: "asc" }],
      select: { rank: true, playerName: true, score: true },
    },
  } satisfies Prisma.TournamentSelect;
}

async function readStoredText(storage: StorageProvider, path: string): Promise<string | null> {
  try {
    const data = await storage.get(path);
    return data ? decodeTextFile(data) : null;
  } catch {
    // A missing or temporarily unreachable object must not break the page; the
    // document card still offers the open/download links.
    return null;
  }
}

export async function getTournamentBySlug(
  slug: string,
  now: Date = new Date(),
): Promise<TournamentDetailData | null> {
  const row = await prisma.tournament.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: detailSelect(now),
  });
  if (!row) return null;

  const orderedFiles = sortTournamentFiles(row.files);
  const storage = getStorageProvider();
  const files: TournamentFileData[] = await Promise.all(
    orderedFiles.map(async (relation) => {
      const text = isTextMime(relation.file.mime)
        ? await readStoredText(storage, relation.file.path)
        : null;
      return {
        id: relation.file.id,
        role: relation.role,
        originalName: relation.file.originalName,
        mime: relation.file.mime,
        size: relation.file.size,
        text,
      };
    }),
  );

  const sectionFlags: AudienceFlagFields[] = row.sections.map((section) => ({
    womenOnly: section.womenOnly,
    seniorsMinAge: section.seniorsMinAge,
    maxAge: section.maxAge,
    ratingMin: section.ratingMin,
    ratingMax: section.ratingMax,
  }));

  const sections: TournamentSectionData[] = row.sections.map((section, index) => {
    const activeCount = section._count.registrations;
    return {
      id: section.id,
      nameFa: section.nameFa,
      nameEn: section.nameEn,
      seats: seatsSummary(section.capacity, activeCount),
      eligibility: sectionAudienceLabels(sectionFlags[index]),
      feeRules: section.feeRules,
    };
  });

  const dorms: DormTypeData[] = row.dormTypes.map((dorm) => ({
    id: dorm.id,
    nameFa: dorm.nameFa,
    nameEn: dorm.nameEn,
    priceToman: dorm.priceToman,
    descriptionFa: dorm.descriptionFa,
    seats: seatsSummary(dorm.capacity, dorm._count.registrations),
  }));

  return {
    id: row.id,
    slug: row.slug,
    titleFa: row.titleFa,
    titleEn: row.titleEn,
    descriptionFa: row.descriptionFa,
    descriptionEn: row.descriptionEn,
    mode: MODE_FROM_PRISMA[row.mode],
    timeControl: TIME_CONTROL_FROM_PRISMA[row.timeControl],
    city: row.city
      ? {
          nameFa: row.city.nameFa,
          nameEn: row.city.nameEn,
          provinceNameFa: row.city.province.nameFa,
          provinceNameEn: row.city.province.nameEn,
        }
      : null,
    venueText: row.venueText,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    registrationOpensAt: row.registrationOpensAt,
    registrationClosesAt: row.registrationClosesAt,
    chessResultsUrl: safeHttpUrl(row.chessResultsUrl),
    requiredFields: row.requiredFields,
    audience: audienceLabels(
      {
        womenOnly: row.womenOnly,
        seniorsMinAge: row.seniorsMinAge,
        maxAge: row.maxAge,
        ratingMin: row.ratingMin,
        ratingMax: row.ratingMax,
      },
      sectionFlags,
    ),
    seats: totalSeatsSummary(
      row.sections.map((section) => ({
        capacity: section.capacity,
        activeCount: section._count.registrations,
      })),
    ),
    registration: registrationState(row, now),
    isPast: row.endsAt.getTime() < now.getTime(),
    sections,
    dorms,
    files,
    results: row.results,
    organizer: {
      slug: row.organizer.slug,
      nameFa: row.organizer.nameFa,
      nameEn: row.organizer.nameEn,
      bio: row.organizer.bio,
      contactPhone: row.organizer.contactPhone,
      contactTelegram: row.organizer.contactTelegram,
      telegramUrl: telegramUrl(row.organizer.contactTelegram),
      logo: row.organizer.logoFile,
    },
  };
}

/** Lightweight existence check so missing or unpublished pages can return a real 404 before streaming. */
export async function publishedTournamentExists(slug: string): Promise<boolean> {
  const row = await prisma.tournament.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: { id: true },
  });
  return row !== null;
}

export type TournamentSeoData = {
  titleFa: string;
  titleEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  posterFileId: string | null;
};

export async function getTournamentSeo(slug: string): Promise<TournamentSeoData | null> {
  const row = await prisma.tournament.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: {
      titleFa: true,
      titleEn: true,
      descriptionFa: true,
      descriptionEn: true,
      files: {
        where: { role: "POSTER" },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 1,
        select: { file: { select: { id: true } } },
      },
    },
  });
  if (!row) return null;
  return {
    titleFa: row.titleFa,
    titleEn: row.titleEn,
    descriptionFa: row.descriptionFa,
    descriptionEn: row.descriptionEn,
    posterFileId: row.files[0]?.file.id ?? null,
  };
}

export async function getUpcomingTournamentCards(
  limit: number,
  now: Date = new Date(),
): Promise<TournamentCardData[]> {
  const safeLimit = Math.min(Math.max(0, Math.trunc(limit)), 24);
  if (safeLimit === 0) return [];
  const rows = await prisma.tournament.findMany({
    where: { status: "PUBLISHED", endsAt: { gte: now } },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take: safeLimit,
    select: cardSelect(now),
  });
  return rows.map((row) => toCardData(row, now));
}

/** Card data for a bounded set of published, non-past tournaments (used by the featured strip). */
export async function getTournamentCardsByIds(
  ids: readonly string[],
  now: Date = new Date(),
): Promise<TournamentCardData[]> {
  const uniqueIds = [...new Set(ids)].filter(Boolean).slice(0, 100);
  if (uniqueIds.length === 0) return [];
  const rows = await prisma.tournament.findMany({
    where: { id: { in: uniqueIds }, status: "PUBLISHED", endsAt: { gte: now } },
    select: cardSelect(now),
  });
  return rows.map((row) => toCardData(row, now));
}

export type OrganizerProfileData = OrganizerSummary & {
  upcoming: TournamentCardData[];
  past: TournamentCardData[];
};

export async function getOrganizerBySlug(
  slug: string,
  now: Date = new Date(),
): Promise<OrganizerProfileData | null> {
  const row = await prisma.organizer.findUnique({
    where: { slug },
    select: {
      slug: true,
      nameFa: true,
      nameEn: true,
      bio: true,
      contactPhone: true,
      contactTelegram: true,
      logoFile: { select: { id: true, originalName: true } },
      tournaments: {
        where: { status: "PUBLISHED" },
        select: cardSelect(now),
      },
    },
  });
  if (!row) return null;

  const cards = row.tournaments.map((tournament) => toCardData(tournament, now));
  const upcoming = cards
    .filter((card) => !card.isPast)
    .sort((left, right) => left.startsAt.getTime() - right.startsAt.getTime() || left.id.localeCompare(right.id));
  const past = cards
    .filter((card) => card.isPast)
    .sort((left, right) => right.startsAt.getTime() - left.startsAt.getTime() || left.id.localeCompare(right.id));

  return {
    slug: row.slug,
    nameFa: row.nameFa,
    nameEn: row.nameEn,
    bio: row.bio,
    contactPhone: row.contactPhone,
    contactTelegram: row.contactTelegram,
    telegramUrl: telegramUrl(row.contactTelegram),
    logo: row.logoFile,
    upcoming,
    past,
  };
}

export async function organizerExists(slug: string): Promise<boolean> {
  const row = await prisma.organizer.findUnique({ where: { slug }, select: { id: true } });
  return row !== null;
}

export type OrganizerSeoData = {
  nameFa: string;
  nameEn: string | null;
  bio: string | null;
  logoFileId: string | null;
};

export async function getOrganizerSeo(slug: string): Promise<OrganizerSeoData | null> {
  const row = await prisma.organizer.findUnique({
    where: { slug },
    select: { nameFa: true, nameEn: true, bio: true, logoFile: { select: { id: true } } },
  });
  if (!row) return null;
  return { nameFa: row.nameFa, nameEn: row.nameEn, bio: row.bio, logoFileId: row.logoFile?.id ?? null };
}
