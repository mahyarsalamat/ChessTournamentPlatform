import { normalizeDigits } from "@/lib/numbers";

export const TOURNAMENT_PAGE_SIZE = 12;

export const MODE_VALUES = ["online", "in_person"] as const;
export type ModeValue = (typeof MODE_VALUES)[number];

export const TIME_CONTROL_VALUES = ["classical", "rapid", "blitz"] as const;
export type TimeControlValue = (typeof TIME_CONTROL_VALUES)[number];

export const AUDIENCE_VALUES = ["open", "women", "seniors", "age_group"] as const;
export type AudienceValue = (typeof AUDIENCE_VALUES)[number];

export const SORT_FIELDS = ["date", "mode", "time_control"] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export const SORT_DIRECTIONS = ["asc", "desc"] as const;
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

/** Raw `searchParams` shape Next.js provides to page components. */
export type RawSearchParams = Record<string, string | string[] | undefined>;

export type TournamentListQuery = {
  mode: ModeValue | null;
  timeControls: TimeControlValue[];
  provinceId: string | null;
  cityId: string | null;
  /** Gregorian ISO calendar dates (`YYYY-MM-DD`); the UI picks them in the chosen calendar. */
  from: string | null;
  to: string | null;
  audience: AudienceValue | null;
  ratingMin: number | null;
  ratingMax: number | null;
  onlyWithFreeSeats: boolean;
  q: string;
  sort: SortField;
  dir: SortDirection;
  includePast: boolean;
  page: number;
};

export const SORT_FIELD_LABEL_KEYS: Record<SortField, string> = {
  date: "sort.date",
  mode: "sort.mode",
  time_control: "sort.timeControl",
};

export function defaultTournamentQuery(): TournamentListQuery {
  return {
    mode: null,
    timeControls: [],
    provinceId: null,
    cityId: null,
    from: null,
    to: null,
    audience: null,
    ratingMin: null,
    ratingMax: null,
    onlyWithFreeSeats: false,
    q: "",
    sort: "date",
    dir: "asc",
    includePast: false,
    page: 1,
  };
}

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_QUERY_LENGTH = 100;
const MAX_RATING = 3500;

function isOneOf<T extends string>(values: readonly T[], value: string | undefined): value is T {
  return value !== undefined && (values as readonly string[]).includes(value);
}

function firstValue(raw: RawSearchParams, key: string): string | undefined {
  const value = raw[key];
  return Array.isArray(value) ? value[0] : value;
}

function allValues(raw: RawSearchParams, key: string): string[] {
  const value = raw[key];
  const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return list.flatMap((entry) => entry.split(",")).map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

function parseBooleanFlag(raw: RawSearchParams, key: string): boolean {
  const value = firstValue(raw, key)?.trim().toLowerCase();
  return value === "1" || value === "true";
}

export function isIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function parseId(raw: RawSearchParams, key: string): string | null {
  const value = firstValue(raw, key)?.trim();
  return value && ID_PATTERN.test(value) ? value : null;
}

function parseDate(raw: RawSearchParams, key: string): string | null {
  const value = firstValue(raw, key)?.trim() ?? "";
  return isIsoCalendarDate(value) ? value : null;
}

function parseRating(raw: RawSearchParams, key: string): number | null {
  const value = firstValue(raw, key)?.trim();
  if (!value) return null;
  const normalized = normalizeDigits(value);
  if (!/^\d{1,4}$/.test(normalized)) return null;
  const amount = Number(normalized);
  return amount <= MAX_RATING ? amount : null;
}

function parsePage(raw: RawSearchParams): number {
  const value = firstValue(raw, "page")?.trim();
  if (!value) return 1;
  const normalized = normalizeDigits(value);
  if (!/^\d{1,6}$/.test(normalized)) return 1;
  const page = Number(normalized);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

/**
 * Reads the list page state from the URL. Unknown or malformed values are
 * ignored and fall back to defaults so hand-edited URLs never crash the page.
 */
export function parseTournamentListQuery(raw: RawSearchParams): TournamentListQuery {
  const base = defaultTournamentQuery();

  const modeValue = firstValue(raw, "mode")?.trim().toLowerCase();
  const mode = isOneOf(MODE_VALUES, modeValue) ? modeValue : null;

  const selectedTimeControls = new Set<TimeControlValue>();
  for (const entry of allValues(raw, "tc")) {
    const value = entry.toLowerCase();
    if (isOneOf(TIME_CONTROL_VALUES, value)) selectedTimeControls.add(value);
  }
  const timeControls = TIME_CONTROL_VALUES.filter((value) => selectedTimeControls.has(value));

  const audienceValue = firstValue(raw, "audience")?.trim().toLowerCase();
  const audience = isOneOf(AUDIENCE_VALUES, audienceValue) ? audienceValue : null;

  const sortValue = firstValue(raw, "sort")?.trim().toLowerCase();
  const sort = isOneOf(SORT_FIELDS, sortValue) ? sortValue : base.sort;

  const dirValue = firstValue(raw, "dir")?.trim().toLowerCase();
  const dir = isOneOf(SORT_DIRECTIONS, dirValue) ? dirValue : base.dir;

  return {
    mode,
    timeControls,
    provinceId: parseId(raw, "province"),
    cityId: parseId(raw, "city"),
    from: parseDate(raw, "from"),
    to: parseDate(raw, "to"),
    audience,
    ratingMin: parseRating(raw, "ratingMin"),
    ratingMax: parseRating(raw, "ratingMax"),
    onlyWithFreeSeats: parseBooleanFlag(raw, "seats"),
    q: (firstValue(raw, "q") ?? "").trim().slice(0, MAX_QUERY_LENGTH),
    sort,
    dir,
    includePast: parseBooleanFlag(raw, "past"),
    page: parsePage(raw),
  };
}

/** Canonical URL representation: defaults are omitted, time controls are ordered. */
export function serializeTournamentListQuery(query: TournamentListQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.mode) params.set("mode", query.mode);
  for (const value of TIME_CONTROL_VALUES) {
    if (query.timeControls.includes(value)) params.append("tc", value);
  }
  if (query.provinceId) params.set("province", query.provinceId);
  if (query.cityId) params.set("city", query.cityId);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.audience) params.set("audience", query.audience);
  if (query.ratingMin !== null) params.set("ratingMin", String(query.ratingMin));
  if (query.ratingMax !== null) params.set("ratingMax", String(query.ratingMax));
  if (query.onlyWithFreeSeats) params.set("seats", "1");
  const term = query.q.trim().slice(0, MAX_QUERY_LENGTH);
  if (term) params.set("q", term);
  if (query.sort !== "date") params.set("sort", query.sort);
  if (query.dir !== "asc") params.set("dir", query.dir);
  if (query.includePast) params.set("past", "1");
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

export function clearTournamentFilters(query: TournamentListQuery): TournamentListQuery {
  return { ...defaultTournamentQuery(), sort: query.sort, dir: query.dir };
}

export function countActiveFilters(query: TournamentListQuery): number {
  let count = 0;
  if (query.mode) count += 1;
  if (query.timeControls.length > 0) count += 1;
  if (query.provinceId || query.cityId) count += 1;
  if (query.from || query.to) count += 1;
  if (query.audience) count += 1;
  if (query.ratingMin !== null || query.ratingMax !== null) count += 1;
  if (query.onlyWithFreeSeats) count += 1;
  if (query.q.trim().length > 0) count += 1;
  if (query.includePast) count += 1;
  return count;
}
