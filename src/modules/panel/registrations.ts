import type { Prisma, RegistrationStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { effectiveCommissionPercent, splitEntryFee } from "@/modules/wallet/calc";
import { activeRegistrationWhere } from "@/modules/tournaments/capacity";
import { assertPanelAccess, PanelError, type PanelActor } from "./errors";
import { PANEL_PAGE_SIZE } from "./schemas";
import { buildCsv } from "./csv";
import faPanel from "@/messages/fa/panel.json";
import enPanel from "@/messages/en/panel.json";
import type { Locale } from "@/lib/i18n/routing";

export type RegistrationFilters = {
  sectionId: string | null;
  status: RegistrationStatus | null;
  q: string;
  page: number;
};

const STATUSES: RegistrationStatus[] = ["PENDING_PAYMENT", "CONFIRMED", "CANCELED", "EXPIRED"];

export function parseRegistrationFilters(raw: Record<string, string | string[] | undefined>): RegistrationFilters {
  const first = (key: string) => {
    const value = raw[key];
    const text = (Array.isArray(value) ? value[0] : value) ?? "";
    return text.trim();
  };
  const statusText = first("status").toUpperCase();
  const pageText = first("page");
  const page = /^\d+$/.test(pageText) ? Math.max(1, Number(pageText)) : 1;
  return {
    sectionId: first("section") || null,
    status: (STATUSES as string[]).includes(statusText) ? (statusText as RegistrationStatus) : null,
    q: first("q").slice(0, 100),
    page,
  };
}

async function loadPanelTournament(actor: PanelActor, tournamentId: string) {
  assertPanelAccess(actor);
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      titleFa: true,
      commissionPercentOverride: true,
      requiredFields: true,
      organizer: {
        select: { userId: true, defaultCommissionPercent: true, slug: true },
      },
      sections: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, nameFa: true, nameEn: true, capacity: true },
      },
    },
  });
  if (!tournament) throw new PanelError("notFound");
  const allowed =
    actor?.role === "ADMIN" ||
    (actor?.role === "ORGANIZER" && actor.id === tournament.organizer.userId);
  if (!allowed) throw new PanelError("forbidden");
  return tournament;
}

function snapshotText(snapshot: Prisma.JsonValue, keys: string[]): string {
  if (snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot)) return "";
  const record = snapshot as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim().length > 0) return value;
    if (typeof value === "number") return String(value);
  }
  return "";
}

/**
 * The national ID is shown to the organizer only when the tournament
 * requires it and the registrant consented. Otherwise the cell stays empty.
 */
export function visibleNationalId(input: {
  requiredFields: readonly string[];
  nationalIdConsent: boolean;
  formSnapshot: Prisma.JsonValue;
}): string {
  if (!input.requiredFields.includes("nationalId") || !input.nationalIdConsent) return "";
  return snapshotText(input.formSnapshot, ["nationalId", "national_id"]);
}

export type PanelRegistrationRow = {
  id: string;
  name: string;
  username: string;
  sectionId: string;
  sectionNameFa: string;
  sectionNameEn: string | null;
  feeToman: number;
  dormFeeToman: number;
  totalToman: number;
  dormNameFa: string | null;
  status: RegistrationStatus;
  createdAt: Date;
  nationalId: string;
  snapshot: Record<string, unknown>;
};

const registrationSelect = {
  id: true,
  status: true,
  entryFeeToman: true,
  dormFeeToman: true,
  totalToman: true,
  nationalIdConsent: true,
  formSnapshot: true,
  createdAt: true,
  user: {
    select: {
      username: true,
      profile: { select: { firstName: true, lastName: true } },
    },
  },
  section: { select: { id: true, nameFa: true, nameEn: true } },
  dormType: { select: { nameFa: true } },
} satisfies Prisma.RegistrationSelect;

type RegistrationRowDb = Prisma.RegistrationGetPayload<{ select: typeof registrationSelect }>;

function toPanelRow(row: RegistrationRowDb, requiredFields: readonly string[]): PanelRegistrationRow {
  const profileName = [row.user.profile?.firstName, row.user.profile?.lastName].filter(Boolean).join(" ").trim();
  const snapshotName = snapshotText(row.formSnapshot, ["firstName", "name"]);
  const snapshotLast = snapshotText(row.formSnapshot, ["lastName"]);
  const name =
    profileName ||
    [snapshotName, snapshotLast].filter(Boolean).join(" ").trim() ||
    row.user.username;
  const snapshot =
    row.formSnapshot !== null && typeof row.formSnapshot === "object" && !Array.isArray(row.formSnapshot)
      ? (row.formSnapshot as Record<string, unknown>)
      : {};
  return {
    id: row.id,
    name,
    username: row.user.username,
    sectionId: row.section.id,
    sectionNameFa: row.section.nameFa,
    sectionNameEn: row.section.nameEn,
    feeToman: row.entryFeeToman,
    dormFeeToman: row.dormFeeToman,
    totalToman: row.totalToman,
    dormNameFa: row.dormType?.nameFa ?? null,
    status: row.status,
    createdAt: row.createdAt,
    nationalId: visibleNationalId({ requiredFields, nationalIdConsent: row.nationalIdConsent, formSnapshot: row.formSnapshot }),
    snapshot,
  };
}

function registrationWhere(tournamentId: string, filters: RegistrationFilters): Prisma.RegistrationWhereInput {
  const where: Prisma.RegistrationWhereInput = { tournamentId };
  if (filters.sectionId) where.sectionId = filters.sectionId;
  if (filters.status) where.status = filters.status;
  if (filters.q) {
    where.OR = [
      { user: { username: { contains: filters.q, mode: "insensitive" } } },
      { user: { profile: { firstName: { contains: filters.q, mode: "insensitive" } } } },
      { user: { profile: { lastName: { contains: filters.q, mode: "insensitive" } } } },
    ];
  }
  return where;
}

export async function listPanelRegistrations(actor: PanelActor, tournamentId: string, filters: RegistrationFilters, now = new Date()) {
  const tournament = await loadPanelTournament(actor, tournamentId);
  const where = registrationWhere(tournamentId, filters);
  const total = await prisma.registration.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PANEL_PAGE_SIZE));
  const page = Math.min(Math.max(1, filters.page), totalPages);
  const rows = total === 0
    ? []
    : await prisma.registration.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * PANEL_PAGE_SIZE,
        take: PANEL_PAGE_SIZE,
        select: registrationSelect,
      });

  const confirmed = await prisma.registration.findMany({
    where: { tournamentId, status: "CONFIRMED" },
    select: { entryFeeToman: true, sectionId: true, ledgerEntry: { select: { commissionToman: true, organizerShareToman: true } } },
  });
  const percent = effectiveCommissionPercent(
    tournament.commissionPercentOverride,
    tournament.organizer.defaultCommissionPercent,
  );
  let grossEntryFees = 0;
  let organizerShare = 0;
  for (const row of confirmed) {
    grossEntryFees += row.entryFeeToman;
    organizerShare += row.ledgerEntry
      ? row.ledgerEntry.organizerShareToman
      : splitEntryFee(row.entryFeeToman, percent).organizerShareToman;
  }

  const sectionRows = await prisma.tournamentSection.findMany({
    where: { tournamentId },
    select: {
      id: true,
      capacity: true,
      _count: { select: { registrations: { where: activeRegistrationWhere(now) } } },
    },
  });
  let seatsLeft = 0;
  for (const section of sectionRows) {
    seatsLeft += Math.max(0, section.capacity - section._count.registrations);
  }

  return {
    tournament: {
      id: tournament.id,
      titleFa: tournament.titleFa,
      sections: tournament.sections,
      requiredFields: tournament.requiredFields,
    },
    items: rows.map((row) => toPanelRow(row, tournament.requiredFields)),
    total,
    page,
    totalPages,
    totals: {
      confirmedCount: confirmed.length,
      seatsLeft,
      grossEntryFees,
      organizerShare,
    },
  };
}

export async function getPanelRegistrationDetail(actor: PanelActor, registrationId: string) {
  assertPanelAccess(actor);
  const row = await prisma.registration.findUnique({
    where: { id: registrationId },
    select: {
      ...registrationSelect,
      tournamentId: true,
      tournament: {
        select: {
          requiredFields: true,
          organizer: { select: { userId: true } },
        },
      },
    },
  });
  if (!row) throw new PanelError("notFound");
  const allowed =
    actor?.role === "ADMIN" ||
    (actor?.role === "ORGANIZER" && actor.id === row.tournament.organizer.userId);
  if (!allowed) throw new PanelError("forbidden");
  return toPanelRow(row, row.tournament.requiredFields);
}

export async function exportTournamentRegistrationsCsv(
  actor: PanelActor,
  tournamentId: string,
  filters: RegistrationFilters,
  locale: Locale,
): Promise<{ csv: string; filename: string }> {
  const tournament = await loadPanelTournament(actor, tournamentId);
  const where = registrationWhere(tournamentId, { ...filters, page: 1 });
  const rows = await prisma.registration.findMany({
    where,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 5000,
    select: registrationSelect,
  });
  const messages = (locale === "fa" ? faPanel : enPanel) as typeof faPanel;
  const headers = messages.registrations.csvHeaders;
  const body = rows.map((row) => {
    const panel = toPanelRow(row, tournament.requiredFields);
    return [
      panel.name,
      panel.username,
      locale === "fa" ? panel.sectionNameFa : (panel.sectionNameEn ?? panel.sectionNameFa),
      String(panel.feeToman),
      String(panel.dormFeeToman),
      String(panel.totalToman),
      panel.dormNameFa ?? "",
      panel.status,
      panel.createdAt.toISOString(),
      panel.nationalId,
    ];
  });
  return {
    csv: buildCsv([headers, ...body]),
    filename: `registrations-${tournament.id}.csv`,
  };
}
