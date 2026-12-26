import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { activeRegistrationWhere } from "@/modules/tournaments/capacity";
import { assertCanManageTournament, assertPanelAccess, PanelError, type PanelActor } from "./errors";
import { PANEL_PAGE_SIZE, slugifyTitle, validateForPublish, type TournamentInput } from "./schemas";

export type TournamentAction = "draft" | "publish";

async function getOrganizerRow(actor: NonNullable<PanelActor>) {
  const organizer = await prisma.organizer.findUnique({
    where: { userId: actor.id },
    select: { id: true, slug: true, userId: true, defaultCommissionPercent: true },
  });
  if (!organizer) {
    if (actor.role === "ADMIN") return null;
    throw new PanelError("organizerNotFound");
  }
  return organizer;
}

async function uniqueTournamentSlug(base: string, tx?: Prisma.TransactionClient): Promise<string> {
  const slugBase = base.length > 0 ? base : "tournament";
  const db = tx ?? prisma;
  let candidate = slugBase;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const existing = await db.tournament.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing) return candidate;
    candidate = `${slugBase}-${attempt + 2}`;
  }
  return `${slugBase}-${Date.now().toString(36)}`;
}

async function loadTournamentForActor(actor: PanelActor, tournamentId: string) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      slug: true,
      status: true,
      organizer: { select: { id: true, userId: true, slug: true } },
    },
  });
  if (!tournament) throw new PanelError("notFound");
  assertCanManageTournament(actor, tournament.organizer.userId);
  return tournament;
}

export type MyTournamentRow = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  status: "DRAFT" | "PUBLISHED" | "CANCELED";
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  taken: number;
  seatsLeft: number;
  confirmedCount: number;
};

export async function listMyTournaments(actor: PanelActor, page = 1, now = new Date()) {
  assertPanelAccess(actor);
  const organizer = await getOrganizerRow(actor as NonNullable<PanelActor>);
  const where: Prisma.TournamentWhereInput =
    actor?.role === "ADMIN" && !organizer
      ? {}
      : organizer
        ? { organizerId: organizer.id }
        : {};
  const total = await prisma.tournament.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PANEL_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const rows = total === 0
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
          endsAt: true,
          sections: {
            select: {
              capacity: true,
              _count: { select: { registrations: { where: activeRegistrationWhere(now) } } },
              registrations: {
                where: { status: "CONFIRMED" },
                select: { id: true },
              },
            },
          },
        },
      });

  const items: MyTournamentRow[] = rows.map((row) => {
    const capacity = row.sections.reduce((sum, s) => sum + s.capacity, 0);
    const taken = row.sections.reduce((sum, s) => sum + s._count.registrations, 0);
    const confirmedCount = row.sections.reduce((sum, s) => sum + s.registrations.length, 0);
    return {
      id: row.id,
      slug: row.slug,
      titleFa: row.titleFa,
      titleEn: row.titleEn,
      status: row.status,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      capacity,
      taken,
      seatsLeft: Math.max(0, capacity - taken),
      confirmedCount,
    };
  });
  return { items, total, page: safePage, totalPages };
}

export async function getTournamentFormData(actor: PanelActor, tournamentId: string) {
  assertPanelAccess(actor);
  await loadTournamentForActor(actor, tournamentId);
  const row = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      slug: true,
      titleFa: true,
      titleEn: true,
      descriptionFa: true,
      descriptionEn: true,
      mode: true,
      timeControl: true,
      cityId: true,
      city: { select: { provinceId: true } },
      venueText: true,
      startsAt: true,
      endsAt: true,
      registrationOpensAt: true,
      registrationClosesAt: true,
      status: true,
      chessResultsUrl: true,
      requiredFields: true,
      womenOnly: true,
      seniorsMinAge: true,
      maxAge: true,
      ratingMin: true,
      ratingMax: true,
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
            orderBy: [{ priority: "asc" }, { id: "asc" }],
            select: {
              id: true,
              labelFa: true,
              labelEn: true,
              amountToman: true,
              hostCityOnly: true,
              gender: true,
              minAge: true,
              maxAge: true,
              isDefault: true,
            },
          },
        },
      },
      dormTypes: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, nameFa: true, nameEn: true, priceToman: true, capacity: true, descriptionFa: true },
      },
      files: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          role: true,
          file: { select: { id: true, originalName: true, mime: true, size: true } },
        },
      },
      results: {
        orderBy: [{ rank: "asc" }],
        select: { rank: true, playerName: true, score: true },
      },
    },
  });
  if (!row) throw new PanelError("notFound");
  return row;
}

async function assertCapacityFloors(tournamentId: string, input: TournamentInput, now: Date) {
  const existing = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      sections: {
        select: {
          id: true,
          nameFa: true,
          capacity: true,
          feeRules: { select: { id: true, _count: { select: { registrations: true } } } },
          _count: { select: { registrations: { where: activeRegistrationWhere(now) } } },
        },
      },
      dormTypes: {
        select: {
          id: true,
          nameFa: true,
          capacity: true,
          _count: { select: { registrations: { where: activeRegistrationWhere(now) } } },
        },
      },
    },
  });
  if (!existing) throw new PanelError("notFound");

  const inputSectionIds = new Set(input.sections.flatMap((s) => (s.id ? [s.id] : [])));
  for (const section of existing.sections) {
    const active = section._count.registrations;
    if (!inputSectionIds.has(section.id)) {
      if (active > 0) throw new PanelError("sectionHasRegistrations");
      continue;
    }
    const next = input.sections.find((s) => s.id === section.id);
    if (next && next.capacity < active) throw new PanelError("capacityBelowReserved");

    const inputFeeIds = new Set(next?.feeRules.flatMap((r) => (r.id ? [r.id] : [])) ?? []);
    for (const rule of section.feeRules) {
      if (!inputFeeIds.has(rule.id) && rule._count.registrations > 0) {
        throw new PanelError("feeRuleInUse");
      }
    }
  }

  const inputDormIds = new Set(input.dorms.flatMap((d) => (d.id ? [d.id] : [])));
  for (const dorm of existing.dormTypes) {
    if (!inputDormIds.has(dorm.id)) continue;
    const next = input.dorms.find((d) => d.id === dorm.id);
    if (next && next.capacity < dorm._count.registrations) {
      throw new PanelError("dormCapacityBelowReserved");
    }
  }
}

function assertPublishable(input: TournamentInput) {
  const issues = validateForPublish(input);
  if (issues.length > 0) throw new PanelError("validation", issues);
}

async function syncTournamentChildren(
  tx: Prisma.TransactionClient,
  tournamentId: string,
  input: TournamentInput,
) {
  const existingSections = await tx.tournamentSection.findMany({
    where: { tournamentId },
    select: { id: true },
  });
  const existingSectionIds = new Set(existingSections.map((s) => s.id));

  for (const sectionInput of input.sections) {
    let sectionId = sectionInput.id && existingSectionIds.has(sectionInput.id) ? sectionInput.id : null;
    const sectionData = {
      nameFa: sectionInput.nameFa,
      nameEn: sectionInput.nameEn,
      capacity: sectionInput.capacity,
      womenOnly: sectionInput.womenOnly,
      seniorsMinAge: sectionInput.seniorsMinAge,
      maxAge: sectionInput.maxAge,
      ratingMin: sectionInput.ratingMin,
      ratingMax: sectionInput.ratingMax,
    };
    if (sectionId) {
      await tx.tournamentSection.update({ where: { id: sectionId }, data: sectionData });
    } else {
      const created = await tx.tournamentSection.create({
        data: { tournamentId, ...sectionData },
        select: { id: true },
      });
      sectionId = created.id;
    }

    const existingRules = await tx.feeRule.findMany({
      where: { sectionId },
      select: { id: true },
    });
    const existingRuleIds = new Set(existingRules.map((r) => r.id));
    const keepRuleIds = new Set<string>();

    // Priorities are assigned sequentially so the @@unique([sectionId, priority]) holds.
    let priority = 0;
    for (const rule of sectionInput.feeRules) {
      priority += 1;
      const ruleData = {
        labelFa: rule.labelFa,
        labelEn: rule.labelEn,
        amountToman: rule.amountToman,
        priority,
        hostCityOnly: rule.isDefault ? false : rule.hostCityOnly,
        gender: rule.isDefault ? null : rule.gender,
        minAge: rule.isDefault ? null : rule.minAge,
        maxAge: rule.isDefault ? null : rule.maxAge,
        isDefault: rule.isDefault,
      };
      if (rule.id && existingRuleIds.has(rule.id)) {
        keepRuleIds.add(rule.id);
        await tx.feeRule.update({ where: { id: rule.id }, data: ruleData });
      } else {
        // Temporary priority far away to avoid a transient unique clash.
        const created = await tx.feeRule.create({
          data: { sectionId, ...ruleData, priority: 1000 + priority },
          select: { id: true },
        });
        keepRuleIds.add(created.id);
        await tx.feeRule.update({ where: { id: created.id }, data: { priority } });
      }
    }
    const staleRules = existingRules.filter((r) => !keepRuleIds.has(r.id)).map((r) => r.id);
    if (staleRules.length > 0) {
      await tx.feeRule.deleteMany({ where: { id: { in: staleRules } } });
    }
  }

  const keepSectionIds = new Set(
    input.sections.flatMap((s) => (s.id && existingSectionIds.has(s.id) ? [s.id] : [])),
  );
  // Newly created sections are not in existingSectionIds; recompute keep set from DB.
  const currentSections = await tx.tournamentSection.findMany({
    where: { tournamentId },
    select: { id: true },
  });
  const staleSections = currentSections
    .filter((s) => existingSectionIds.has(s.id) && !keepSectionIds.has(s.id))
    .map((s) => s.id);
  if (staleSections.length > 0) {
    await tx.tournamentSection.deleteMany({ where: { id: { in: staleSections } } });
  }

  // Dormitories: update in place, create new, delete removed (registrations SetNull).
  const existingDorms = await tx.dormType.findMany({ where: { tournamentId }, select: { id: true } });
  const existingDormIds = new Set(existingDorms.map((d) => d.id));
  const keepDormIds = new Set<string>();
  for (const dorm of input.dorms) {
    const data = {
      nameFa: dorm.nameFa,
      nameEn: dorm.nameEn,
      priceToman: dorm.priceToman,
      capacity: dorm.capacity,
      descriptionFa: dorm.descriptionFa,
    };
    if (dorm.id && existingDormIds.has(dorm.id)) {
      keepDormIds.add(dorm.id);
      await tx.dormType.update({ where: { id: dorm.id }, data });
    } else {
      const created = await tx.dormType.create({ data: { tournamentId, ...data }, select: { id: true } });
      keepDormIds.add(created.id);
    }
  }
  await tx.dormType.deleteMany({ where: { tournamentId, id: { notIn: [...keepDormIds] } } });

  await tx.tournamentResult.deleteMany({ where: { tournamentId } });
  const seenRanks = new Set<number>();
  for (const result of input.results) {
    if (seenRanks.has(result.rank)) continue;
    seenRanks.add(result.rank);
    await tx.tournamentResult.create({
      data: { tournamentId, rank: result.rank, playerName: result.playerName, score: result.score },
    });
  }
}

function baseData(input: TournamentInput) {
  return {
    titleFa: input.titleFa,
    titleEn: input.titleEn,
    descriptionFa: input.descriptionFa,
    descriptionEn: input.descriptionEn,
    mode: input.mode,
    timeControl: input.timeControl,
    cityId: input.cityId,
    venueText: input.venueText,
    startsAt: new Date(input.startsAt),
    endsAt: new Date(input.endsAt),
    registrationOpensAt: new Date(input.registrationOpensAt),
    registrationClosesAt: new Date(input.registrationClosesAt),
    chessResultsUrl: input.chessResultsUrl,
    requiredFields: [...input.requiredFields],
    womenOnly: input.womenOnly,
    seniorsMinAge: input.seniorsMinAge,
    maxAge: input.maxAge,
    ratingMin: input.ratingMin,
    ratingMax: input.ratingMax,
  };
}

export async function createTournament(actor: PanelActor, input: TournamentInput, action: TournamentAction) {
  assertPanelAccess(actor);
  const organizer = await getOrganizerRow(actor as NonNullable<PanelActor>);
  if (!organizer) throw new PanelError("organizerNotFound");
  if (action === "publish") assertPublishable(input);

  return prisma.$transaction(async (tx) => {
    const slug = await uniqueTournamentSlug(slugifyTitle(input.titleEn ?? input.titleFa) || organizer.slug, tx);
    const tournament = await tx.tournament.create({
      data: {
        organizerId: organizer.id,
        slug,
        status: action === "publish" ? "PUBLISHED" : "DRAFT",
        ...baseData(input),
      },
      select: { id: true, slug: true, status: true },
    });
    await syncTournamentChildren(tx, tournament.id, input);
    return tournament;
  });
}

export async function updateTournament(
  actor: PanelActor,
  tournamentId: string,
  input: TournamentInput,
  action: TournamentAction,
  now = new Date(),
) {
  assertPanelAccess(actor);
  const current = await loadTournamentForActor(actor, tournamentId);
  if (current.status === "CANCELED") throw new PanelError("tournamentCanceled");
  if (action === "publish") assertPublishable(input);
  await assertCapacityFloors(tournamentId, input, now);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.tournament.update({
      where: { id: tournamentId },
      data: {
        ...baseData(input),
        status: action === "publish" ? "PUBLISHED" : current.status === "PUBLISHED" && action === "draft" ? "DRAFT" : current.status,
      },
      select: { id: true, slug: true, status: true },
    });
    await syncTournamentChildren(tx, tournamentId, input);
    return updated;
  });
}

export async function setTournamentStatus(actor: PanelActor, tournamentId: string, action: "publish" | "unpublish" | "cancel") {
  assertPanelAccess(actor);
  await loadTournamentForActor(actor, tournamentId);
  if (action === "unpublish") {
    return prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: "DRAFT" },
      select: { id: true, slug: true, status: true },
    });
  }
  if (action === "cancel") {
    return prisma.tournament.update({
      where: { id: tournamentId },
      data: { status: "CANCELED" },
      select: { id: true, slug: true, status: true },
    });
  }
  // publish: re-validate the stored tournament before flipping the status.
  const form = await getTournamentFormData(actor, tournamentId);
  const input: TournamentInput = {
    titleFa: form.titleFa,
    titleEn: form.titleEn,
    descriptionFa: form.descriptionFa,
    descriptionEn: form.descriptionEn,
    mode: form.mode,
    timeControl: form.timeControl,
    provinceId: form.city?.provinceId ?? null,
    cityId: form.cityId,
    venueText: form.venueText,
    startsAt: form.startsAt.toISOString(),
    endsAt: form.endsAt.toISOString(),
    registrationOpensAt: form.registrationOpensAt.toISOString(),
    registrationClosesAt: form.registrationClosesAt.toISOString(),
    chessResultsUrl: form.chessResultsUrl,
    requiredFields: form.requiredFields.filter((f): f is TournamentInput["requiredFields"][number] =>
      (["firstName","lastName","birthDate","gender","nationalId","federationCode","fideId","ratingClassical","ratingRapid","ratingBlitz","clubs","provinceId","cityId"] as string[]).includes(f),
    ),
    womenOnly: form.womenOnly,
    seniorsMinAge: form.seniorsMinAge,
    maxAge: form.maxAge,
    ratingMin: form.ratingMin,
    ratingMax: form.ratingMax,
    sections: form.sections.map((s) => ({
      id: s.id,
      nameFa: s.nameFa,
      nameEn: s.nameEn,
      capacity: s.capacity,
      womenOnly: s.womenOnly,
      seniorsMinAge: s.seniorsMinAge,
      maxAge: s.maxAge,
      ratingMin: s.ratingMin,
      ratingMax: s.ratingMax,
      feeRules: s.feeRules.map((r) => ({
        id: r.id,
        labelFa: r.labelFa,
        labelEn: r.labelEn,
        amountToman: r.amountToman,
        hostCityOnly: r.hostCityOnly,
        gender: r.gender,
        minAge: r.minAge,
        maxAge: r.maxAge,
        isDefault: r.isDefault,
      })),
    })),
    dorms: form.dormTypes.map((d) => ({
      id: d.id,
      nameFa: d.nameFa,
      nameEn: d.nameEn,
      priceToman: d.priceToman,
      capacity: d.capacity,
      descriptionFa: d.descriptionFa,
    })),
    results: form.results.map((r) => ({ rank: r.rank, playerName: r.playerName, score: r.score })),
  };
  assertPublishable(input);
  return prisma.tournament.update({
    where: { id: tournamentId },
    data: { status: "PUBLISHED" },
    select: { id: true, slug: true, status: true },
  });
}
