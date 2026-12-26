import { describe, expect, it } from "vitest";
import {
  buildTournamentListWhere,
  buildTournamentOrderBy,
  restrictToTournamentIds,
  tehranDayStart,
} from "./query";
import {
  defaultTournamentQuery,
  parseTournamentListQuery,
  serializeTournamentListQuery,
  type RawSearchParams,
  type TournamentListQuery,
} from "./schemas";

const now = new Date("2026-12-26T12:00:00.000Z");

function query(overrides: Partial<TournamentListQuery> = {}): TournamentListQuery {
  return { ...defaultTournamentQuery(), ...overrides };
}

function rawFromParams(params: URLSearchParams): RawSearchParams {
  const raw: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    raw[key] = values.length === 1 ? values[0] : values;
  }
  return raw;
}

describe("tournament list URL state", () => {
  it("uses documented defaults for an empty URL", () => {
    expect(parseTournamentListQuery({})).toEqual(defaultTournamentQuery());
  });

  it("parses every filter, sort and pagination value", () => {
    const parsed = parseTournamentListQuery({
      mode: "online",
      tc: ["blitz", "classical", "unknown", "classical"],
      province: "prov_1",
      city: "city_1",
      from: "2026-01-01",
      to: "2026-01-31",
      audience: "women",
      ratingMin: "1200",
      ratingMax: "۲۴۰۰",
      seats: "1",
      q: "  rapid cup  ",
      sort: "time_control",
      dir: "desc",
      past: "true",
      page: "2",
    });

    expect(parsed).toEqual({
      mode: "online",
      timeControls: ["classical", "blitz"],
      provinceId: "prov_1",
      cityId: "city_1",
      from: "2026-01-01",
      to: "2026-01-31",
      audience: "women",
      ratingMin: 1200,
      ratingMax: 2400,
      onlyWithFreeSeats: true,
      q: "rapid cup",
      sort: "time_control",
      dir: "desc",
      includePast: true,
      page: 2,
    });
  });

  it("accepts comma-separated time controls as well as repeated params", () => {
    expect(parseTournamentListQuery({ tc: "rapid,classical" }).timeControls).toEqual(["classical", "rapid"]);
  });

  it("ignores malformed values instead of failing", () => {
    const parsed = parseTournamentListQuery({
      mode: "teleport",
      tc: "ultra",
      province: "bad id!",
      city: "../etc",
      from: "2026-02-30",
      to: "not-a-date",
      audience: "robots",
      ratingMin: "4000",
      ratingMax: "-5",
      q: "x".repeat(500),
      sort: "price",
      dir: "sideways",
      page: "0",
    });

    expect(parsed).toEqual({
      ...defaultTournamentQuery(),
      q: "x".repeat(100),
    });
  });

  it("serializes canonically and round-trips", () => {
    const original: TournamentListQuery = {
      mode: "in_person",
      timeControls: ["blitz", "rapid"],
      provinceId: "p1",
      cityId: "c1",
      from: "2026-03-01",
      to: "2026-03-07",
      audience: "seniors",
      ratingMin: 1500,
      ratingMax: 1900,
      onlyWithFreeSeats: true,
      q: "open cup",
      sort: "mode",
      dir: "desc",
      includePast: true,
      page: 3,
    };

    const params = serializeTournamentListQuery(original);
    expect(params.toString()).toBe(
      "mode=in_person&tc=rapid&tc=blitz&province=p1&city=c1&from=2026-03-01&to=2026-03-07&audience=seniors&ratingMin=1500&ratingMax=1900&seats=1&q=open+cup&sort=mode&dir=desc&past=1&page=3",
    );
    expect(parseTournamentListQuery(rawFromParams(params))).toEqual({
      ...original,
      timeControls: ["rapid", "blitz"],
    });
  });

  it("omits default values so clean links stay short", () => {
    expect(serializeTournamentListQuery(defaultTournamentQuery()).toString()).toBe("");
  });
});

describe("buildTournamentListWhere", () => {
  it("shows only published upcoming tournaments by default", () => {
    expect(buildTournamentListWhere(query(), now)).toEqual({
      AND: [{ status: "PUBLISHED" }, { endsAt: { gte: now } }],
    });
  });

  it("includes past tournaments when opted in", () => {
    expect(buildTournamentListWhere(query({ includePast: true }), now)).toEqual({ status: "PUBLISHED" });
  });

  it("combines every filter into an AND clause", () => {
    const where = buildTournamentListWhere(
      query({
        mode: "in_person",
        timeControls: ["classical", "blitz"],
        provinceId: "province_tehran",
        cityId: "city_tehran",
        from: "2026-12-01",
        to: "2026-12-31",
        audience: "women",
        ratingMin: 1200,
        ratingMax: 1800,
        q: "championship",
        includePast: true,
      }),
      now,
    );

    expect(where).toEqual({
      AND: [
        { status: "PUBLISHED" },
        { mode: "IN_PERSON" },
        { timeControl: { in: ["CLASSICAL", "BLITZ"] } },
        { cityId: "city_tehran" },
        { city: { provinceId: "province_tehran" } },
        { startsAt: { gte: tehranDayStart("2026-12-01") } },
        { startsAt: { lt: tehranDayStart("2027-01-01") } },
        { OR: [{ womenOnly: true }, { sections: { some: { womenOnly: true } } }] },
        { OR: [{ ratingMax: null }, { ratingMax: { gte: 1200 } }] },
        { OR: [{ ratingMin: null }, { ratingMin: { lte: 1800 } }] },
        {
          OR: [
            { titleFa: { contains: "championship", mode: "insensitive" } },
            { titleEn: { contains: "championship", mode: "insensitive" } },
          ],
        },
      ],
    });
  });

  it("treats Tehran calendar dates as UTC+03:30 day boundaries", () => {
    expect(tehranDayStart("2026-01-01").toISOString()).toBe("2025-12-31T20:30:00.000Z");
    expect(tehranDayStart("2026-01-31").toISOString()).toBe("2026-01-30T20:30:00.000Z");
    const endOfMonth = buildTournamentListWhere(query({ to: "2026-01-31" }), now) as {
      AND: Array<{ startsAt?: { lt?: Date } }>;
    };
    expect(endOfMonth.AND[2].startsAt?.lt?.toISOString()).toBe("2026-01-31T20:30:00.000Z");
  });

  it("maps audience filters to tournament-level flags and sections", () => {
    expect(buildTournamentListWhere(query({ audience: "open", includePast: true }), now)).toEqual({
      AND: [
        { status: "PUBLISHED" },
        {
          womenOnly: false,
          seniorsMinAge: null,
          maxAge: null,
          sections: { some: { womenOnly: false, seniorsMinAge: null, maxAge: null } },
        },
      ],
    });
    expect(buildTournamentListWhere(query({ audience: "seniors", includePast: true }), now)).toEqual({
      AND: [
        { status: "PUBLISHED" },
        { OR: [{ seniorsMinAge: { not: null } }, { sections: { some: { seniorsMinAge: { not: null } } } }] },
      ],
    });
    expect(buildTournamentListWhere(query({ audience: "age_group", includePast: true }), now)).toEqual({
      AND: [
        { status: "PUBLISHED" },
        { OR: [{ maxAge: { not: null } }, { sections: { some: { maxAge: { not: null } } } }] },
      ],
    });
  });

  it("matches rating filters as range overlap with open-ended limits", () => {
    expect(buildTournamentListWhere(query({ ratingMin: 1500, includePast: true }), now)).toEqual({
      AND: [
        { status: "PUBLISHED" },
        { OR: [{ ratingMax: null }, { ratingMax: { gte: 1500 } }] },
      ],
    });
    expect(buildTournamentListWhere(query({ ratingMax: 1600, includePast: true }), now)).toEqual({
      AND: [
        { status: "PUBLISHED" },
        { OR: [{ ratingMin: null }, { ratingMin: { lte: 1600 } }] },
      ],
    });
  });

  it("restricts to resolved free-seat ids", () => {
    const base = query({ includePast: true });
    expect(restrictToTournamentIds(buildTournamentListWhere(base, now), ["t1", "t2"])).toEqual({
      AND: [{ status: "PUBLISHED" }, { id: { in: ["t1", "t2"] } }],
    });
  });
});

describe("buildTournamentOrderBy", () => {
  it("sorts by date with start date and id tie-breakers", () => {
    expect(buildTournamentOrderBy("date", "asc")).toEqual([{ startsAt: "asc" }, { id: "asc" }]);
    expect(buildTournamentOrderBy("date", "desc")).toEqual([{ startsAt: "desc" }, { id: "asc" }]);
  });

  it("sorts by mode and time control in both directions", () => {
    expect(buildTournamentOrderBy("mode", "asc")).toEqual([
      { mode: "asc" },
      { startsAt: "asc" },
      { id: "asc" },
    ]);
    expect(buildTournamentOrderBy("mode", "desc")).toEqual([
      { mode: "desc" },
      { startsAt: "asc" },
      { id: "asc" },
    ]);
    expect(buildTournamentOrderBy("time_control", "asc")).toEqual([
      { timeControl: "asc" },
      { startsAt: "asc" },
      { id: "asc" },
    ]);
    expect(buildTournamentOrderBy("time_control", "desc")).toEqual([
      { timeControl: "desc" },
      { startsAt: "asc" },
      { id: "asc" },
    ]);
  });
});
