import { describe, expect, it } from "vitest";
import {
  classifyFilterChange,
  emptyFilterForm,
  filterFormToQuery,
  formHasActiveFilters,
  queryToFilterForm,
  type FilterFormValues,
} from "./form";
import { defaultTournamentQuery, type TournamentListQuery } from "./schemas";
import { localizedTextOrNull } from "./localize";
import { localizedTournamentListHref } from "./links";

function query(overrides: Partial<TournamentListQuery> = {}): TournamentListQuery {
  return { ...defaultTournamentQuery(), ...overrides };
}

describe("filter form conversion", () => {
  it("maps a parsed query into editable form values", () => {
    const form = queryToFilterForm(
      query({
        mode: "in_person",
        timeControls: ["blitz", "classical"],
        provinceId: "prov_tehran",
        cityId: "city_tehran",
        from: "2026-12-01",
        to: "2026-12-31",
        audience: "seniors",
        ratingMin: 1600,
        ratingMax: 2200,
        onlyWithFreeSeats: true,
        q: "open cup",
        includePast: true,
      }),
    );

    expect(form).toEqual({
      mode: "in_person",
      timeControls: ["classical", "blitz"],
      provinceId: "prov_tehran",
      cityId: "city_tehran",
      from: "2026-12-01",
      to: "2026-12-31",
      audience: "seniors",
      ratingMin: "1600",
      ratingMax: "2200",
      onlyWithFreeSeats: true,
      q: "open cup",
      includePast: true,
    });
  });

  it("round-trips every filter and keeps sort while resetting pagination", () => {
    const original = query({
      mode: "online",
      timeControls: ["rapid", "blitz"],
      provinceId: "prov_fars",
      cityId: "city_shiraz",
      from: "2027-01-05",
      to: "2027-02-10",
      audience: "age_group",
      ratingMin: 1000,
      ratingMax: 1800,
      onlyWithFreeSeats: true,
      q: "  youth blitz  ",
      sort: "time_control",
      dir: "desc",
      includePast: true,
      page: 3,
    });

    const rebuilt = filterFormToQuery(
      queryToFilterForm(original),
      original.sort,
      original.dir,
    );

    expect(rebuilt).toEqual({ ...original, q: "youth blitz", page: 1 });
  });

  it("normalizes free-form inputs and discards invalid values", () => {
    const form: FilterFormValues = {
      ...emptyFilterForm(),
      timeControls: ["blitz", "classical", "classical"],
      from: "2027-02-30",
      to: "not-a-date",
      ratingMin: "۲۴۰۰",
      ratingMax: "۱۲۰۰",
      q: `  ${"x".repeat(150)}  `,
    };

    const built = filterFormToQuery(form, "date", "asc");

    expect(built.timeControls).toEqual(["classical", "blitz"]);
    expect(built.from).toBeNull();
    expect(built.to).toBeNull();
    // An inverted rating range is swapped so the overlap test still matches something.
    expect(built.ratingMin).toBe(1200);
    expect(built.ratingMax).toBe(2400);
    expect(built.q).toHaveLength(100);
    expect(built.q.startsWith("xxx")).toBe(true);
    expect(built.page).toBe(1);
  });

  it("ignores ratings outside 0..3500 while keeping valid bounds", () => {
    const built = filterFormToQuery(
      { ...emptyFilterForm(), ratingMin: "3501", ratingMax: "0" },
      "date",
      "asc",
    );
    expect(built.ratingMin).toBeNull();
    expect(built.ratingMax).toBe(0);
  });

  it("classifies changes so only discrete controls apply immediately", () => {
    const base = emptyFilterForm();
    expect(classifyFilterChange(base, base)).toBe("none");
    expect(classifyFilterChange(base, { ...base, q: "cup" })).toBe("text");
    expect(classifyFilterChange(base, { ...base, ratingMin: "1500" })).toBe("text");
    expect(classifyFilterChange(base, { ...base, mode: "online" })).toBe("immediate");
    expect(classifyFilterChange(base, { ...base, timeControls: ["rapid"] })).toBe("immediate");
    expect(classifyFilterChange(base, { ...base, includePast: true })).toBe("immediate");
    expect(classifyFilterChange({ ...base, q: "a" }, { ...base, q: "a", onlyWithFreeSeats: true })).toBe(
      "immediate",
    );
  });

  it("reports whether any filter is active", () => {
    const base = emptyFilterForm();
    expect(formHasActiveFilters(base)).toBe(false);
    expect(formHasActiveFilters({ ...base, q: "   " })).toBe(false);
    expect(formHasActiveFilters({ ...base, includePast: true })).toBe(true);
    expect(formHasActiveFilters({ ...base, cityId: "city_1" })).toBe(true);
  });
});

describe("localized text fallback", () => {
  it("prefers the active language and falls back to the other field", () => {
    expect(localizedTextOrNull("fa", "متن", "Text")).toBe("متن");
    expect(localizedTextOrNull("en", "متن", "Text")).toBe("Text");
    expect(localizedTextOrNull("en", "متن", null)).toBe("متن");
    expect(localizedTextOrNull("fa", null, "Text")).toBe("Text");
    expect(localizedTextOrNull("fa", "  ", null)).toBeNull();
    expect(localizedTextOrNull("en", null, "")).toBeNull();
  });
});

describe("list links", () => {
  it("builds locale-prefixed canonical list URLs with repeated time controls", () => {
    const state = query({ timeControls: ["classical", "rapid"], page: 2 });
    expect(localizedTournamentListHref("fa", state)).toBe(
      "/fa/tournaments?tc=classical&tc=rapid&page=2",
    );
    expect(localizedTournamentListHref("en", defaultTournamentQuery())).toBe("/en/tournaments");
    expect(localizedTournamentListHref("en", state, { page: 1 })).toBe(
      "/en/tournaments?tc=classical&tc=rapid",
    );
  });
});
