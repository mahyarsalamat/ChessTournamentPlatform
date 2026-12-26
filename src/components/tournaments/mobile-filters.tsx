"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Calendar } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import { formatNumber } from "@/lib/numbers";
import type { ProvinceOption } from "@/modules/profiles/queries";
import {
  emptyFilterForm,
  filterFormToQuery,
  queryToFilterForm,
  type FilterFormValues,
} from "@/modules/tournaments/form";
import { countActiveFilters } from "@/modules/tournaments/schemas";
import { FilterFields } from "./filter-fields";
import { canonicalQuerySearch, queryFromSearchParams } from "./search-params";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type MobileFiltersProps = {
  provinces: readonly ProvinceOption[];
  calendar: Calendar;
  locale: Locale;
  today: string;
};

/**
 * Mobile filter trigger and bottom sheet. Edits stay in a local draft until
 * Apply; Reset clears the draft while keeping the separate sort choice.
 */
export function MobileFilters({ provinces, calendar, locale, today }: MobileFiltersProps) {
  const t = useTranslations("tournaments");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = useMemo(() => queryFromSearchParams(searchParams), [searchParams]);
  const activeCount = countActiveFilters(query);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<FilterFormValues>(() => queryToFilterForm(query));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!open) return;
    const sheet = sheetRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheet?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !sheet) return;
      const nodes = Array.from(sheet.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (node) => node.offsetParent !== null,
      );
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, close]);

  function openSheet() {
    setDraft(queryToFilterForm(query));
    setOpen(true);
  }

  function applyFilters() {
    const nextQuery = filterFormToQuery(draft, query.sort, query.dir);
    const search = canonicalQuerySearch(nextQuery);
    close();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openSheet}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="action-outline min-h-11 shrink-0 px-3 xl:hidden"
      >
        <SlidersHorizontal size={17} aria-hidden />
        <span>{t("list.filtersButton")}</span>
        {activeCount > 0 && (
          <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
            {formatNumber(activeCount, locale)}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label={t("list.closeFilters")}
            onClick={close}
            className="absolute inset-0 h-full w-full cursor-default bg-black/45"
          />
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-filters-title"
            tabIndex={-1}
            className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t bg-card shadow-[0_-12px_40px_#00000033] outline-none"
          >
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
              <h2 id="mobile-filters-title" className="text-lg font-bold">
                {t("list.filtersTitle")}
              </h2>
              <button
                type="button"
                onClick={close}
                className="control -me-1"
                aria-label={t("list.closeFilters")}
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-4">
              <FilterFields
                idPrefix="mobile-filters"
                value={draft}
                onChange={setDraft}
                provinces={provinces}
                calendar={calendar}
                locale={locale}
                today={today}
                portalDates
              />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
              <button
                type="button"
                onClick={() => setDraft(emptyFilterForm())}
                className="action-outline min-w-0 px-2"
              >
                {t("list.filtersReset")}
              </button>
              <button type="button" onClick={applyFilters} className="action min-w-0 px-2">
                {t("list.filtersApply")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
