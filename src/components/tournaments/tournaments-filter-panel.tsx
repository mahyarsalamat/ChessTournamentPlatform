"use client";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Calendar } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import type { ProvinceOption } from "@/modules/profiles/queries";
import {
  classifyFilterChange,
  emptyFilterForm,
  filterFormToQuery,
  formHasActiveFilters,
  queryToFilterForm,
  type FilterFormValues,
} from "@/modules/tournaments/form";
import type { TournamentListQuery } from "@/modules/tournaments/schemas";
import { FilterFields } from "./filter-fields";
import { canonicalQuerySearch, queryFromSearchParams } from "./search-params";

const DEBOUNCE_MS = 450;

type TournamentsFilterPanelProps = {
  provinces: readonly ProvinceOption[];
  calendar: Calendar;
  locale: Locale;
  today: string;
};

/**
 * Desktop filter sidebar. Discrete controls update the URL immediately; text
 * and rating fields wait for a short pause. All state lives in the URL so a
 * reload or shared link reproduces the same result set.
 */
export function TournamentsFilterPanel({ provinces, calendar, locale, today }: TournamentsFilterPanelProps) {
  const t = useTranslations("tournaments");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = useMemo(() => queryFromSearchParams(searchParams), [searchParams]);
  const canonical = useMemo(() => canonicalQuerySearch(query), [query]);

  const [form, setForm] = useState<FilterFormValues>(() => queryToFilterForm(query));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingQueryRef = useRef<TournamentListQuery | null>(null);
  const desiredCanonicalRef = useRef<string | null>(null);
  const currentCanonicalRef = useRef(canonical);

  useEffect(() => {
    const desired = desiredCanonicalRef.current;
    if (desired !== null) {
      if (desired === canonical) {
        desiredCanonicalRef.current = null;
        currentCanonicalRef.current = canonical;
      }
      return;
    }
    currentCanonicalRef.current = canonical;
    setForm(queryToFilterForm(query));
  }, [canonical, query]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function commit(nextQuery: TournamentListQuery) {
    const search = canonicalQuerySearch(nextQuery);
    if (search === currentCanonicalRef.current) return;
    desiredCanonicalRef.current = search;
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  function handleChange(next: FilterFormValues) {
    const kind = classifyFilterChange(form, next);
    if (kind === "none") return;
    setForm(next);
    const nextQuery = filterFormToQuery(next, query.sort, query.dir);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (kind === "immediate") {
      pendingQueryRef.current = null;
      commit(nextQuery);
      return;
    }

    pendingQueryRef.current = nextQuery;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const pending = pendingQueryRef.current;
      pendingQueryRef.current = null;
      if (pending) commit(pending);
    }, DEBOUNCE_MS);
  }

  function resetFilters() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingQueryRef.current = null;
    const cleared = emptyFilterForm();
    setForm(cleared);
    commit(filterFormToQuery(cleared, query.sort, query.dir));
  }

  return (
    <aside className="hidden xl:block" aria-label={t("list.filtersTitle")}>
      <div className="sticky top-4 rounded-xl border bg-card p-4 shadow-sm">
        <h2 className="mb-4 text-base font-bold">{t("list.filtersTitle")}</h2>
        <FilterFields
          idPrefix="desktop-filters"
          value={form}
          onChange={handleChange}
          provinces={provinces}
          calendar={calendar}
          locale={locale}
          today={today}
        />
        {formHasActiveFilters(form) && (
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border bg-card px-3 text-sm font-bold hover:bg-soft hover:text-primary"
          >
            <RotateCcw size={15} aria-hidden />
            {t("list.filtersReset")}
          </button>
        )}
      </div>
    </aside>
  );
}
