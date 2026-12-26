import type { Prisma, TimeControl, TournamentMode } from "@prisma/client";
import type {
  AudienceValue,
  ModeValue,
  SortField,
  TimeControlValue,
  TournamentListQuery,
} from "./schemas";

export const MODE_TO_PRISMA: Record<ModeValue, TournamentMode> = {
  online: "ONLINE",
  in_person: "IN_PERSON",
};

export const TIME_CONTROL_TO_PRISMA: Record<TimeControlValue, TimeControl> = {
  classical: "CLASSICAL",
  rapid: "RAPID",
  blitz: "BLITZ",
};

// Asia/Tehran has been fixed at UTC+03:30 without DST since 2022. The calendar
// picker always produces Gregorian ISO dates; these helpers turn a chosen
// calendar day into an exact instant in Tehran.
const TEHRAN_OFFSET = "+03:30";

export function tehranDayStart(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000${TEHRAN_OFFSET}`);
}

function nextCalendarDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

function audienceCondition(audience: AudienceValue): Prisma.TournamentWhereInput {
  switch (audience) {
    case "open":
      return {
        womenOnly: false,
        seniorsMinAge: null,
        maxAge: null,
        sections: { some: { womenOnly: false, seniorsMinAge: null, maxAge: null } },
      };
    case "women":
      return { OR: [{ womenOnly: true }, { sections: { some: { womenOnly: true } } }] };
    case "seniors":
      return { OR: [{ seniorsMinAge: { not: null } }, { sections: { some: { seniorsMinAge: { not: null } } } }] };
    case "age_group":
      return { OR: [{ maxAge: { not: null } }, { sections: { some: { maxAge: { not: null } } } }] };
  }
}

/**
 * Translates validated URL filters into one Prisma `where` clause. Results are
 * always restricted to PUBLISHED tournaments; past events are hidden unless
 * the user opted in. `onlyWithFreeSeats` needs capacity arithmetic and is
 * added by the service after resolving free tournament ids.
 */
export function buildTournamentListWhere(
  query: TournamentListQuery,
  now: Date = new Date(),
): Prisma.TournamentWhereInput {
  const conditions: Prisma.TournamentWhereInput[] = [{ status: "PUBLISHED" }];

  if (!query.includePast) conditions.push({ endsAt: { gte: now } });
  if (query.mode) conditions.push({ mode: MODE_TO_PRISMA[query.mode] });
  if (query.timeControls.length > 0) {
    conditions.push({ timeControl: { in: query.timeControls.map((value) => TIME_CONTROL_TO_PRISMA[value]) } });
  }
  if (query.cityId) conditions.push({ cityId: query.cityId });
  if (query.provinceId) conditions.push({ city: { provinceId: query.provinceId } });

  if (query.from) conditions.push({ startsAt: { gte: tehranDayStart(query.from) } });
  if (query.to) conditions.push({ startsAt: { lt: tehranDayStart(nextCalendarDate(query.to)) } });

  if (query.audience) conditions.push(audienceCondition(query.audience));

  // Rating filters match any overlap with the tournament's range; a missing
  // bound on the tournament means open-ended.
  if (query.ratingMin !== null) {
    conditions.push({ OR: [{ ratingMax: null }, { ratingMax: { gte: query.ratingMin } }] });
  }
  if (query.ratingMax !== null) {
    conditions.push({ OR: [{ ratingMin: null }, { ratingMin: { lte: query.ratingMax } }] });
  }

  const term = query.q.trim();
  if (term) {
    conditions.push({
      OR: [
        { titleFa: { contains: term, mode: "insensitive" } },
        { titleEn: { contains: term, mode: "insensitive" } },
      ],
    });
  }

  return conditions.length === 1 ? conditions[0] : { AND: conditions };
}

/** Adds an explicit id restriction (used for the free-seats filter). */
export function restrictToTournamentIds(
  where: Prisma.TournamentWhereInput,
  ids: readonly string[],
): Prisma.TournamentWhereInput {
  return { AND: [where, { id: { in: [...ids] } }] };
}

/**
 * Sorting is independent from filtering. Date asc puts the soonest upcoming
 * event first; mode and time control use the enum order
 * (ONLINE→IN_PERSON, CLASSICAL→RAPID→BLITZ) with the start date as tie-breaker.
 */
export function buildTournamentOrderBy(
  sort: SortField,
  dir: "asc" | "desc",
): Prisma.TournamentOrderByWithRelationInput[] {
  const tieBreak: Prisma.TournamentOrderByWithRelationInput[] = [{ startsAt: "asc" }, { id: "asc" }];
  switch (sort) {
    case "mode":
      return [{ mode: dir }, ...tieBreak];
    case "time_control":
      return [{ timeControl: dir }, ...tieBreak];
    case "date":
      return [{ startsAt: dir }, { id: "asc" }];
  }
}

export function orderByFromQuery(query: TournamentListQuery): Prisma.TournamentOrderByWithRelationInput[] {
  return buildTournamentOrderBy(query.sort, query.dir);
}
