"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import {
  SORT_FIELDS,
  SORT_FIELD_LABEL_KEYS,
  type SortField,
  type TournamentListQuery,
} from "@/modules/tournaments/schemas";
import { canonicalQuerySearch, queryFromSearchParams } from "./search-params";

/**
 * Sorting is independent from filtering: changing the field or direction keeps
 * every active filter and only resets pagination.
 */
export function SortControl() {
  const t = useTranslations("tournaments");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = useMemo(() => queryFromSearchParams(searchParams), [searchParams]);

  function commit(nextQuery: TournamentListQuery) {
    const search = canonicalQuerySearch(nextQuery);
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  const directionLabel = t(query.dir === "asc" ? "list.ascending" : "list.descending");

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <label htmlFor="tournament-sort" className="hidden text-sm text-muted-foreground sm:inline">
        {t("list.sortLabel")}
      </label>
      <select
        id="tournament-sort"
        aria-label={t("list.sortLabel")}
        className="field min-h-11 w-auto min-w-0 max-w-[11rem] py-1.5"
        value={query.sort}
        onChange={(event) => commit({ ...query, sort: event.target.value as SortField, page: 1 })}
      >
        {SORT_FIELDS.map((field) => (
          <option key={field} value={field}>
            {t(SORT_FIELD_LABEL_KEYS[field])}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => commit({ ...query, dir: query.dir === "asc" ? "desc" : "asc", page: 1 })}
        className="action-outline min-h-11 shrink-0 px-3"
        aria-label={`${t("list.sortDirection")}: ${directionLabel}`}
        title={t("list.sortDirection")}
      >
        {query.dir === "asc" ? <ArrowUp size={17} aria-hidden /> : <ArrowDown size={17} aria-hidden />}
        <span className="text-xs sm:text-sm">{directionLabel}</span>
      </button>
    </div>
  );
}
