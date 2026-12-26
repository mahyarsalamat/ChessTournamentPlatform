import { normalizeDigits } from "@/lib/numbers";
import {
  isIsoCalendarDate,
  TIME_CONTROL_VALUES,
  type AudienceValue,
  type ModeValue,
  type SortDirection,
  type SortField,
  type TimeControlValue,
  type TournamentListQuery,
} from "./schemas";

/** Editable filter values held by the list page controls before URL serialization. */
export type FilterFormValues = {
  mode: ModeValue | "";
  timeControls: TimeControlValue[];
  provinceId: string;
  cityId: string;
  from: string;
  to: string;
  audience: AudienceValue | "";
  ratingMin: string;
  ratingMax: string;
  onlyWithFreeSeats: boolean;
  q: string;
  includePast: boolean;
};

const MAX_RATING = 3500;
const MAX_QUERY_LENGTH = 100;

export function queryToFilterForm(query: TournamentListQuery): FilterFormValues {
  return {
    mode: query.mode ?? "",
    timeControls: TIME_CONTROL_VALUES.filter((value) => query.timeControls.includes(value)),
    provinceId: query.provinceId ?? "",
    cityId: query.cityId ?? "",
    from: query.from ?? "",
    to: query.to ?? "",
    audience: query.audience ?? "",
    ratingMin: query.ratingMin === null ? "" : String(query.ratingMin),
    ratingMax: query.ratingMax === null ? "" : String(query.ratingMax),
    onlyWithFreeSeats: query.onlyWithFreeSeats,
    q: query.q,
    includePast: query.includePast,
  };
}

function parseRatingInput(value: string): number | null {
  const normalized = normalizeDigits(value.trim());
  if (!/^\d{1,4}$/.test(normalized)) return null;
  const amount = Number(normalized);
  return amount <= MAX_RATING ? amount : null;
}

export function filterFormToQuery(
  form: FilterFormValues,
  sort: SortField,
  dir: SortDirection,
): TournamentListQuery {
  let ratingMin = parseRatingInput(form.ratingMin);
  let ratingMax = parseRatingInput(form.ratingMax);
  if (ratingMin !== null && ratingMax !== null && ratingMin > ratingMax) {
    [ratingMin, ratingMax] = [ratingMax, ratingMin];
  }

  return {
    mode: form.mode || null,
    timeControls: TIME_CONTROL_VALUES.filter((value) => form.timeControls.includes(value)),
    provinceId: form.provinceId || null,
    cityId: form.cityId || null,
    from: isIsoCalendarDate(form.from) ? form.from : null,
    to: isIsoCalendarDate(form.to) ? form.to : null,
    audience: form.audience || null,
    ratingMin,
    ratingMax,
    onlyWithFreeSeats: form.onlyWithFreeSeats,
    q: form.q.trim().slice(0, MAX_QUERY_LENGTH),
    sort,
    dir,
    includePast: form.includePast,
    page: 1,
  };
}

export function emptyFilterForm(): FilterFormValues {
  return {
    mode: "",
    timeControls: [],
    provinceId: "",
    cityId: "",
    from: "",
    to: "",
    audience: "",
    ratingMin: "",
    ratingMax: "",
    onlyWithFreeSeats: false,
    q: "",
    includePast: false,
  };
}

export type FilterChangeKind = "none" | "text" | "immediate";

/**
 * Text and rating fields wait for a short pause before touching the URL; every
 * discrete control applies immediately.
 */
export function classifyFilterChange(previous: FilterFormValues, next: FilterFormValues): FilterChangeKind {
  if (previous === next) return "none";
  const discreteChanged =
    previous.mode !== next.mode ||
    previous.timeControls.join(",") !== next.timeControls.join(",") ||
    previous.provinceId !== next.provinceId ||
    previous.cityId !== next.cityId ||
    previous.from !== next.from ||
    previous.to !== next.to ||
    previous.audience !== next.audience ||
    previous.onlyWithFreeSeats !== next.onlyWithFreeSeats ||
    previous.includePast !== next.includePast;
  if (discreteChanged) return "immediate";
  const textChanged =
    previous.q !== next.q || previous.ratingMin !== next.ratingMin || previous.ratingMax !== next.ratingMax;
  return textChanged ? "text" : "none";
}

export function formHasActiveFilters(form: FilterFormValues): boolean {
  return (
    form.mode !== "" ||
    form.timeControls.length > 0 ||
    form.provinceId !== "" ||
    form.cityId !== "" ||
    form.from !== "" ||
    form.to !== "" ||
    form.audience !== "" ||
    form.ratingMin.trim() !== "" ||
    form.ratingMax.trim() !== "" ||
    form.onlyWithFreeSeats ||
    form.q.trim() !== "" ||
    form.includePast
  );
}
