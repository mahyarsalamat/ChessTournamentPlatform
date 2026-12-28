import { prisma } from "@/lib/db";
import { consumeRateLimit, prismaRateLimitStore } from "@/lib/rate-limit";
import { assertAdmin, PanelError, type PanelActor } from "@/modules/panel/errors";
import { getTournamentCardsByIds, type TournamentCardData } from "@/modules/tournaments/service";
import { writeAuditInTx } from "@/modules/wallet/service";
import {
  FEATURED_CLICK_RATE_LIMIT,
  featuredClickBucket,
  MAX_FEATURED_ITEMS,
  type FeaturedKindValue,
} from "./rules";
import type { FeaturedItemInput } from "./schemas";

export { FEATURED_CLICK_RATE_LIMIT, featuredClickBucket };

export type FeaturedStripItem = {
  id: string;
  kind: FeaturedKindValue;
  tournament: TournamentCardData;
};

function parseWindow(input: Pick<FeaturedItemInput, "startsAt" | "endsAt">): { startsAt: Date; endsAt: Date } {
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime())) {
    throw new PanelError("validation", [{ path: "startsAt", code: "invalidDateTime" }]);
  }
  if (Number.isNaN(endsAt.getTime())) {
    throw new PanelError("validation", [{ path: "endsAt", code: "invalidDateTime" }]);
  }
  if (startsAt.getTime() >= endsAt.getTime()) {
    throw new PanelError("validation", [{ path: "endsAt", code: "windowOutOfOrder" }]);
  }
  return { startsAt, endsAt };
}

/**
 * Public strip: active display windows whose tournament is published, not
 * past and still has free seats. At most eight items, ordered by sortOrder.
 * One item per tournament is kept so the strip never repeats a card.
 */
export async function getFeaturedStrip(now: Date = new Date()): Promise<FeaturedStripItem[]> {
  const items = await prisma.featuredItem.findMany({
    where: {
      startsAt: { lte: now },
      endsAt: { gte: now },
      tournament: { status: "PUBLISHED", endsAt: { gte: now } },
    },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    take: 100,
    select: { id: true, kind: true, tournamentId: true },
  });
  if (items.length === 0) return [];

  const cards = await getTournamentCardsByIds(
    items.map((item) => item.tournamentId),
    now,
  );
  const cardById = new Map(cards.map((card) => [card.id, card]));

  const seenTournaments = new Set<string>();
  const strip: FeaturedStripItem[] = [];
  for (const item of items) {
    if (seenTournaments.has(item.tournamentId)) continue;
    const card = cardById.get(item.tournamentId);
    if (!card || card.seats.isFull || card.isPast) continue;
    seenTournaments.add(item.tournamentId);
    strip.push({ id: item.id, kind: item.kind, tournament: card });
    if (strip.length >= MAX_FEATURED_ITEMS) break;
  }
  return strip;
}

/** Maps tournament id to its active featured kind for the label slot on list cards. */
export async function getFeaturedKindMap(now: Date = new Date()): Promise<Record<string, FeaturedKindValue>> {
  const strip = await getFeaturedStrip(now);
  const map: Record<string, FeaturedKindValue> = {};
  for (const item of strip) map[item.tournament.id] = item.kind;
  return map;
}

export type AdminFeaturedStatus = "active" | "scheduled" | "ended" | "ineligible";

export type AdminFeaturedItem = {
  id: string;
  kind: FeaturedKindValue;
  startsAt: Date;
  endsAt: Date;
  sortOrder: number;
  clicks: number;
  status: AdminFeaturedStatus;
  tournament: {
    id: string;
    slug: string;
    titleFa: string;
    titleEn: string | null;
    status: "DRAFT" | "PUBLISHED" | "CANCELED";
    startsAt: Date;
    endsAt: Date;
  };
};

export async function listAdminFeaturedItems(actor: PanelActor, now: Date = new Date()) {
  assertAdmin(actor);
  const [rawItems, candidateTournaments] = await Promise.all([
    prisma.featuredItem.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        kind: true,
        startsAt: true,
        endsAt: true,
        sortOrder: true,
        clicks: true,
        tournament: {
          select: {
            id: true,
            slug: true,
            titleFa: true,
            titleEn: true,
            status: true,
            startsAt: true,
            endsAt: true,
          },
        },
      },
    }),
    prisma.tournament.findMany({
      where: { status: "PUBLISHED", endsAt: { gte: now } },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      take: 100,
      select: { id: true, slug: true, titleFa: true, titleEn: true, startsAt: true, endsAt: true },
    }),
  ]);

  const ids = [...new Set([...rawItems.map((item) => item.tournament.id), ...candidateTournaments.map((t) => t.id)])];
  const cards = ids.length > 0 ? await getTournamentCardsByIds(ids, now) : [];
  const cardById = new Map(cards.map((card) => [card.id, card]));
  const eligibleIds = new Set(
    cards.filter((card) => !card.seats.isFull && !card.isPast).map((card) => card.id),
  );

  const items: AdminFeaturedItem[] = rawItems.map((item) => {
    let status: AdminFeaturedStatus;
    if (item.startsAt.getTime() > now.getTime()) status = "scheduled";
    else if (item.endsAt.getTime() < now.getTime()) status = "ended";
    else if (!eligibleIds.has(item.tournament.id)) status = "ineligible";
    else status = "active";
    return { ...item, status };
  });

  // The add form only offers tournaments that would be eligible right now.
  const tournaments = candidateTournaments.filter((tournament) => {
    const card = cardById.get(tournament.id);
    return card !== undefined && !card.seats.isFull && !card.isPast;
  });

  return { items, tournaments };
}

export async function createFeaturedItem(actor: PanelActor, input: FeaturedItemInput) {
  assertAdmin(actor);
  const window = parseWindow(input);
  const tournament = await prisma.tournament.findUnique({
    where: { id: input.tournamentId },
    select: { id: true, titleFa: true, status: true },
  });
  if (!tournament) throw new PanelError("notFound");

  return prisma.$transaction(async (tx) => {
    const last = await tx.featuredItem.aggregate({ _max: { sortOrder: true } });
    const sortOrder = (last._max.sortOrder ?? -1) + 1;
    const item = await tx.featuredItem.create({
      data: {
        tournamentId: input.tournamentId,
        kind: input.kind,
        startsAt: window.startsAt,
        endsAt: window.endsAt,
        sortOrder,
      },
      select: { id: true, tournamentId: true, kind: true, startsAt: true, endsAt: true, sortOrder: true, clicks: true },
    });
    await writeAuditInTx(tx, actor?.id ?? null, "FEATURED_CREATED", "FeaturedItem", item.id, {
      tournamentId: input.tournamentId,
      kind: input.kind,
      startsAt: window.startsAt.toISOString(),
      endsAt: window.endsAt.toISOString(),
    });
    return item;
  });
}

export async function updateFeaturedItem(actor: PanelActor, id: string, input: FeaturedItemInput) {
  assertAdmin(actor);
  const window = parseWindow(input);
  const tournament = await prisma.tournament.findUnique({
    where: { id: input.tournamentId },
    select: { id: true },
  });
  if (!tournament) throw new PanelError("notFound");

  return prisma.$transaction(async (tx) => {
    const existing = await tx.featuredItem.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new PanelError("notFound");
    const item = await tx.featuredItem.update({
      where: { id },
      data: {
        tournamentId: input.tournamentId,
        kind: input.kind,
        startsAt: window.startsAt,
        endsAt: window.endsAt,
      },
      select: { id: true, tournamentId: true, kind: true, startsAt: true, endsAt: true, sortOrder: true, clicks: true },
    });
    await writeAuditInTx(tx, actor?.id ?? null, "FEATURED_UPDATED", "FeaturedItem", id, {
      tournamentId: input.tournamentId,
      kind: input.kind,
      startsAt: window.startsAt.toISOString(),
      endsAt: window.endsAt.toISOString(),
    });
    return item;
  });
}

export async function deleteFeaturedItem(actor: PanelActor, id: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.featuredItem.findUnique({
      where: { id },
      select: { id: true, tournamentId: true, kind: true },
    });
    if (!existing) throw new PanelError("notFound");
    await tx.featuredItem.delete({ where: { id } });
    await writeAuditInTx(tx, actor?.id ?? null, "FEATURED_DELETED", "FeaturedItem", id, {
      tournamentId: existing.tournamentId,
      kind: existing.kind,
    });
    return { id };
  });
}

export async function reorderFeaturedItems(actor: PanelActor, ids: string[]) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.featuredItem.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    const existingIds = new Set(existing.map((item) => item.id));
    if (ids.some((id) => !existingIds.has(id))) throw new PanelError("notFound");
    const ordered = [...ids, ...existing.map((item) => item.id).filter((id) => !ids.includes(id))];
    for (const [index, id] of ordered.entries()) {
      await tx.featuredItem.update({ where: { id }, data: { sortOrder: index } });
    }
    await writeAuditInTx(tx, actor?.id ?? null, "FEATURED_REORDERED", "FeaturedItem", "order", { ids: ordered });
    return { ids: ordered };
  });
}

export type FeaturedClickResult =
  | { status: "recorded" }
  | { status: "notFound" }
  | { status: "rateLimited"; retryAfterSeconds: number };

/** Counts a click on an item, rate limited per IP + item. */
export async function recordFeaturedClick(
  itemId: string,
  ip: string,
  now: Date = new Date(),
): Promise<FeaturedClickResult> {
  const limit = await consumeRateLimit(
    prismaRateLimitStore,
    featuredClickBucket(ip, itemId),
    FEATURED_CLICK_RATE_LIMIT,
    now,
  );
  if (!limit.allowed) return { status: "rateLimited", retryAfterSeconds: limit.retryAfterSeconds };

  const updated = await prisma.featuredItem.updateMany({
    where: { id: itemId },
    data: { clicks: { increment: 1 } },
  });
  if (updated.count === 0) return { status: "notFound" };
  return { status: "recorded" };
}
