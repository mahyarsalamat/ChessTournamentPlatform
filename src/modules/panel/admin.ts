import type { Prisma, RegistrationStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditInTx } from "@/modules/wallet/service";
import { assertAdmin, PanelError, type PanelActor } from "./errors";
import { PANEL_PAGE_SIZE, slugifyTitle } from "./schemas";
import { buildCsv } from "./csv";
import faPanel from "@/messages/fa/panel.json";
import enPanel from "@/messages/en/panel.json";
import type { Locale } from "@/lib/i18n/routing";
import type { RoleValue } from "@/modules/auth/roles";
import { tehranLocalToUtc } from "@/lib/tehran-time";

function paginate(total: number, page: number) {
  const totalPages = Math.max(1, Math.ceil(total / PANEL_PAGE_SIZE));
  return { totalPages, page: Math.min(Math.max(1, page), totalPages) };
}

export type AdminUserFilters = { q: string; page: number };

export async function listAdminUsers(actor: PanelActor, filters: AdminUserFilters) {
  assertAdmin(actor);
  const where: Prisma.UserWhereInput = filters.q
    ? {
        OR: [
          { username: { contains: filters.q, mode: "insensitive" } },
          { phone: { contains: filters.q } },
          { email: { contains: filters.q, mode: "insensitive" } },
        ],
      }
    : {};
  const total = await prisma.user.count({ where });
  const { page, totalPages } = paginate(total, filters.page);
  const items = total === 0
    ? []
    : await prisma.user.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * PANEL_PAGE_SIZE,
        take: PANEL_PAGE_SIZE,
        select: {
          id: true,
          username: true,
          phone: true,
          email: true,
          role: true,
          createdAt: true,
          profile: { select: { firstName: true, lastName: true } },
          organizer: { select: { id: true, slug: true, defaultCommissionPercent: true, _count: { select: { tournaments: true } } } },
          wallet: { select: { balanceToman: true } },
          _count: { select: { registrations: true } },
        },
      });
  return { items, total, page, totalPages };
}

export async function changeUserRole(actor: PanelActor, targetUserId: string, role: RoleValue) {
  assertAdmin(actor);
  if (actor?.id === targetUserId && role !== "ADMIN") throw new PanelError("cannotChangeOwnRole");
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, username: true, role: true, organizer: { select: { id: true, slug: true } } },
    });
    if (!target) throw new PanelError("userNotFound");
    await tx.user.update({ where: { id: target.id }, data: { role } });

    let organizerSlug: string | null = target.organizer?.slug ?? null;
    if (role === "ORGANIZER" && !target.organizer) {
      const base = slugifyTitle(target.username) || "organizer";
      let slug = base;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const existing = await tx.organizer.findUnique({ where: { slug }, select: { id: true } });
        if (!existing) break;
        slug = `${base}-${attempt + 2}`;
      }
      const created = await tx.organizer.create({
        data: { userId: target.id, slug, nameFa: target.username, defaultCommissionPercent: 10 },
        select: { slug: true },
      });
      organizerSlug = created.slug;
    }

    await writeAuditInTx(tx, actor?.id ?? null, "USER_ROLE_CHANGED", "User", target.id, {
      username: target.username,
      from: target.role,
      to: role,
      organizerSlug,
    });
    return { userId: target.id, username: target.username, role, organizerSlug };
  });
}

export async function setOrganizerDefaultCommission(actor: PanelActor, organizerId: string, percent: number) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const organizer = await tx.organizer.update({
      where: { id: organizerId },
      data: { defaultCommissionPercent: percent },
      select: { id: true, slug: true, defaultCommissionPercent: true, userId: true },
    }).catch(() => {
      throw new PanelError("organizerNotFound");
    });
    await writeAuditInTx(tx, actor?.id ?? null, "COMMISSION_CHANGED", "Organizer", organizer.id, {
      slug: organizer.slug,
      percent,
    });
    return organizer;
  });
}

export async function listAdminTournaments(actor: PanelActor, page: number, q = "") {
  assertAdmin(actor);
  const where: Prisma.TournamentWhereInput = q
    ? { OR: [{ titleFa: { contains: q, mode: "insensitive" } }, { titleEn: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] }
    : {};
  const total = await prisma.tournament.count({ where });
  const { page: safePage, totalPages } = paginate(total, page);
  const items = total === 0
    ? []
    : await prisma.tournament.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (safePage - 1) * PANEL_PAGE_SIZE,
        take: PANEL_PAGE_SIZE,
        select: {
          id: true,
          slug: true,
          titleFa: true,
          titleEn: true,
          status: true,
          startsAt: true,
          commissionPercentOverride: true,
          organizer: { select: { id: true, slug: true, nameFa: true, defaultCommissionPercent: true } },
          _count: { select: { registrations: { where: { status: "CONFIRMED" } } } },
        },
      });
  return { items, total, page: safePage, totalPages };
}

export async function setTournamentCommissionOverride(actor: PanelActor, tournamentId: string, percent: number | null) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.tournament.update({
      where: { id: tournamentId },
      data: { commissionPercentOverride: percent },
      select: { id: true, slug: true, commissionPercentOverride: true },
    }).catch(() => {
      throw new PanelError("notFound");
    });
    await writeAuditInTx(tx, actor?.id ?? null, "COMMISSION_CHANGED", "Tournament", tournamentId, {
      slug: updated.slug,
      commissionPercentOverride: percent,
    });
    return updated;
  });
}

export async function adminUnpublishTournament(actor: PanelActor, tournamentId: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.tournament.update({
      where: { id: tournamentId },
      data: { status: "DRAFT" },
      select: { id: true, slug: true, status: true },
    }).catch(() => {
      throw new PanelError("notFound");
    });
    await writeAuditInTx(tx, actor?.id ?? null, "TOURNAMENT_UNPUBLISHED", "Tournament", tournamentId, { slug: updated.slug });
    return updated;
  });
}

export async function adminDeleteTournament(actor: PanelActor, tournamentId: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const tournament = await tx.tournament.findUnique({
      where: { id: tournamentId },
      select: { id: true, slug: true, titleFa: true, _count: { select: { registrations: { where: { status: "CONFIRMED" } } } } },
    });
    if (!tournament) throw new PanelError("notFound");
    if (tournament._count.registrations > 0) throw new PanelError("hasConfirmedRegistrations");
    await tx.tournament.delete({ where: { id: tournamentId } });
    await writeAuditInTx(tx, actor?.id ?? null, "TOURNAMENT_DELETED", "Tournament", tournamentId, {
      slug: tournament.slug,
      titleFa: tournament.titleFa,
    });
    return { id: tournamentId };
  });
}

export type AdminRegistrationFilters = {
  q: string;
  status: RegistrationStatus | null;
  organizerId: string | null;
  page: number;
};

const ADMIN_REG_STATUSES: RegistrationStatus[] = ["PENDING_PAYMENT", "CONFIRMED", "CANCELED", "EXPIRED"];

export function parseAdminRegistrationFilters(raw: Record<string, string | string[] | undefined>): AdminRegistrationFilters {
  const first = (key: string) => {
    const value = raw[key];
    return ((Array.isArray(value) ? value[0] : value) ?? "").trim();
  };
  const statusText = first("status").toUpperCase();
  return {
    q: first("q").slice(0, 100),
    status: (ADMIN_REG_STATUSES as string[]).includes(statusText) ? (statusText as RegistrationStatus) : null,
    organizerId: first("organizer") || null,
    page: /^\d+$/.test(first("page")) ? Math.max(1, Number(first("page"))) : 1,
  };
}

export async function listAdminRegistrations(actor: PanelActor, filters: AdminRegistrationFilters) {
  assertAdmin(actor);
  const where: Prisma.RegistrationWhereInput = {};
  if (filters.status) where.status = filters.status;
  if (filters.organizerId) where.tournament = { organizerId: filters.organizerId };
  if (filters.q) {
    where.OR = [
      { user: { username: { contains: filters.q, mode: "insensitive" } } },
      { tournament: { titleFa: { contains: filters.q, mode: "insensitive" } } },
      { tournament: { slug: { contains: filters.q, mode: "insensitive" } } },
    ];
  }
  const total = await prisma.registration.count({ where });
  const { page, totalPages } = paginate(total, filters.page);
  const items = total === 0
    ? []
    : await prisma.registration.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * PANEL_PAGE_SIZE,
        take: PANEL_PAGE_SIZE,
        select: {
          id: true,
          status: true,
          entryFeeToman: true,
          dormFeeToman: true,
          totalToman: true,
          createdAt: true,
          user: { select: { id: true, username: true } },
          tournament: {
            select: {
              id: true,
              slug: true,
              titleFa: true,
              titleEn: true,
              organizer: { select: { id: true, slug: true, nameFa: true } },
            },
          },
          section: { select: { nameFa: true, nameEn: true } },
        },
      });
  const organizers = await prisma.organizer.findMany({
    orderBy: { nameFa: "asc" },
    select: { id: true, slug: true, nameFa: true },
  });
  return { items, total, page, totalPages, organizers };
}

export type MoneyReportFilters = {
  from: Date | null;
  to: Date | null;
  organizerId: string | null;
  page: number;
};

function ledgerWhere(filters: MoneyReportFilters): Prisma.LedgerEntryWhereInput {
  const where: Prisma.LedgerEntryWhereInput = {};
  if (filters.from || filters.to) {
    where.createdAt = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lte: filters.to } : {}),
    };
  }
  if (filters.organizerId) where.registration = { tournament: { organizerId: filters.organizerId } };
  return where;
}

export async function getMoneyReport(actor: PanelActor, filters: MoneyReportFilters) {
  assertAdmin(actor);
  const where = ledgerWhere(filters);
  const totals = await prisma.ledgerEntry.aggregate({
    where,
    _sum: { grossToman: true, commissionToman: true, organizerShareToman: true },
    _count: { _all: true },
  });
  const total = totals._count._all;
  const { page, totalPages } = paginate(total, filters.page);
  const items = total === 0
    ? []
    : await prisma.ledgerEntry.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * PANEL_PAGE_SIZE,
        take: PANEL_PAGE_SIZE,
        select: {
          id: true,
          grossToman: true,
          commissionPercent: true,
          commissionToman: true,
          organizerShareToman: true,
          createdAt: true,
          registration: {
            select: {
              id: true,
              user: { select: { username: true } },
              tournament: {
                select: {
                  slug: true,
                  titleFa: true,
                  organizer: { select: { id: true, slug: true, nameFa: true } },
                },
              },
            },
          },
        },
      });
  const organizers = await prisma.organizer.findMany({
    orderBy: { nameFa: "asc" },
    select: { id: true, slug: true, nameFa: true },
  });
  const auditLogs = await prisma.auditLog.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
    select: {
      id: true,
      action: true,
      entity: true,
      entityId: true,
      meta: true,
      createdAt: true,
      actor: { select: { username: true } },
    },
  });
  return {
    totals: {
      grossToman: totals._sum.grossToman ?? 0,
      commissionToman: totals._sum.commissionToman ?? 0,
      organizerShareToman: totals._sum.organizerShareToman ?? 0,
      count: total,
    },
    items,
    total,
    page,
    totalPages,
    organizers,
    auditLogs,
  };
}

export async function exportMoneyReportCsv(actor: PanelActor, filters: MoneyReportFilters, locale: Locale) {
  assertAdmin(actor);
  const where = ledgerWhere(filters);
  const rows = await prisma.ledgerEntry.findMany({
    where,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 10000,
    select: {
      grossToman: true,
      commissionPercent: true,
      commissionToman: true,
      organizerShareToman: true,
      createdAt: true,
      registration: {
        select: {
          user: { select: { username: true } },
          tournament: { select: { slug: true, titleFa: true, organizer: { select: { nameFa: true } } } },
        },
      },
    },
  });
  const messages = (locale === "fa" ? faPanel : enPanel) as typeof faPanel;
  return {
    csv: buildCsv([
      messages.money.csvHeaders,
      ...rows.map((row) => [
        row.createdAt.toISOString(),
        row.registration.tournament.organizer.nameFa,
        row.registration.tournament.titleFa,
        row.registration.user.username,
        String(row.grossToman),
        String(row.commissionPercent),
        String(row.commissionToman),
        String(row.organizerShareToman),
      ]),
    ]),
    filename: "money-report.csv",
  };
}

export function parseMoneyFilters(raw: Record<string, string | string[] | undefined>): MoneyReportFilters {
  const first = (key: string) => {
    const value = raw[key];
    return ((Array.isArray(value) ? value[0] : value) ?? "").trim();
  };
  const fromText = first("from");
  const toText = first("to");
  const from = fromText ? tehranLocalToUtc(fromText, "00:00") : null;
  const to = toText ? tehranLocalToUtc(toText, "23:59") : null;
  return {
    from,
    to,
    organizerId: first("organizer") || null,
    page: /^\d+$/.test(first("page")) ? Math.max(1, Number(first("page"))) : 1,
  };
}
