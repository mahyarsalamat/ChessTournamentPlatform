"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, MousePointerClick } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { FieldError } from "@/components/profile/field-error";
import { useToast } from "@/components/toast";
import type { Calendar } from "@/lib/dates";
import { formatDateTime } from "@/lib/dates";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { formatNumber } from "@/lib/numbers";
import { isoToTehranDateTimeInput, tehranDateTimeInputToIso } from "@/lib/tehran-time";
import { FEATURED_KINDS, type FeaturedKindValue } from "@/modules/featured/rules";
import { ConfirmButton } from "./confirm-button";
import { panelFetch, panelJsonInit } from "./panel-api";

export type FeaturedAdminStatus = "active" | "scheduled" | "ended" | "ineligible";

export type FeaturedAdminRow = {
  id: string;
  kind: FeaturedKindValue;
  startsAt: string;
  endsAt: string;
  sortOrder: number;
  clicks: number;
  status: FeaturedAdminStatus;
  tournament: {
    id: string;
    slug: string;
    titleFa: string;
    titleEn: string | null;
    status: "DRAFT" | "PUBLISHED" | "CANCELED";
    startsAt: string;
    endsAt: string;
  };
};

export type FeaturedTournamentOption = {
  id: string;
  titleFa: string;
  titleEn: string | null;
  startsAt: string;
};

type AdminFeaturedManagerProps = {
  items: FeaturedAdminRow[];
  tournaments: FeaturedTournamentOption[];
  defaultStartsAt: string;
  defaultEndsAt: string;
  locale: Locale;
  calendar: Calendar;
};

const KNOWN_ERROR_CODES = new Set([
  "unauthorized",
  "forbidden",
  "notFound",
  "validation",
  "required",
  "invalidDateTime",
  "windowOutOfOrder",
  "duplicateItems",
]);

const STATUS_STYLES: Record<FeaturedAdminStatus, string> = {
  active: "border-primary/25 bg-soft text-primary",
  scheduled: "border-highlight/60 bg-highlight/20 text-foreground",
  ended: "border-border bg-background text-muted-foreground",
  ineligible: "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300",
};

const STATUS_KEYS: Record<FeaturedAdminStatus, "featured.statusActive" | "featured.statusScheduled" | "featured.statusEnded" | "featured.statusIneligible"> = {
  active: "featured.statusActive",
  scheduled: "featured.statusScheduled",
  ended: "featured.statusEnded",
  ineligible: "featured.statusIneligible",
};

function localizedTitle(locale: Locale, titleFa: string, titleEn: string | null): string {
  const en = titleEn?.trim();
  return locale === "en" && en ? en : titleFa;
}

function firstIssueCode(result: { error?: string; issues?: Array<{ code: string }> }): string {
  return result.issues?.[0]?.code ?? result.error ?? "validation";
}

export function AdminFeaturedManager({
  items,
  tournaments,
  defaultStartsAt,
  defaultEndsAt,
  locale,
  calendar,
}: AdminFeaturedManagerProps) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [tournamentId, setTournamentId] = useState(tournaments[0]?.id ?? "");
  const [kind, setKind] = useState<FeaturedKindValue>("FEATURED");
  const [startsAt, setStartsAt] = useState(defaultStartsAt);
  const [endsAt, setEndsAt] = useState(defaultEndsAt);

  function errorText(code: string | undefined): string {
    if (code && KNOWN_ERROR_CODES.has(code)) return t(`errors.${code}` as "errors.validation");
    return t("errors.validation");
  }

  async function addItem() {
    if (!tournamentId) {
      setAddError(errorText("required"));
      return;
    }
    const startsIso = tehranDateTimeInputToIso(startsAt);
    const endsIso = tehranDateTimeInputToIso(endsAt);
    if (!startsIso || !endsIso) {
      setAddError(errorText("invalidDateTime"));
      return;
    }
    setAdding(true);
    setAddError(null);
    const result = await panelFetch(
      "/api/panel/admin/featured",
      panelJsonInit("POST", { tournamentId, kind, startsAt: startsIso, endsAt: endsIso }),
    );
    setAdding(false);
    if (!result.ok) {
      const code = firstIssueCode(result);
      setAddError(errorText(code));
      toast({ tone: "error", title: errorText(code) });
      return;
    }
    toast({ tone: "success", title: t("saved") });
    router.refresh();
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (reordering || target < 0 || target >= items.length) return;
    const ids = items.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    setReordering(true);
    const result = await panelFetch("/api/panel/admin/featured/reorder", panelJsonInit("POST", { ids }));
    setReordering(false);
    if (result.ok) {
      router.refresh();
      return;
    }
    const code = firstIssueCode(result);
    toast({ tone: "error", title: errorText(code) });
  }

  return (
    <div className="min-w-0 space-y-5">
      <section className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5" aria-labelledby="featured-add-title">
        <h2 id="featured-add-title" className="text-base font-bold">
          {t("featured.addTitle")}
        </h2>
        {tournaments.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("featured.noTournaments")}</p>
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="min-w-0 sm:col-span-2 xl:col-span-1">
                <label htmlFor="featured-add-tournament" className="field-label">
                  {t("featured.tournament")}
                </label>
                <select
                  id="featured-add-tournament"
                  className="field"
                  value={tournamentId}
                  onChange={(event) => setTournamentId(event.target.value)}
                >
                  {tournaments.map((tournament) => (
                    <option key={tournament.id} value={tournament.id}>
                      {localizedTitle(locale, tournament.titleFa, tournament.titleEn)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="featured-add-kind" className="field-label">
                  {t("featured.kind")}
                </label>
                <select
                  id="featured-add-kind"
                  className="field"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as FeaturedKindValue)}
                >
                  {FEATURED_KINDS.map((value) => (
                    <option key={value} value={value}>
                      {t(`featured.kinds.${value}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="featured-add-start" className="field-label">
                  {t("featured.startsAt")}
                </label>
                <input
                  id="featured-add-start"
                  type="datetime-local"
                  dir="ltr"
                  className="field"
                  value={startsAt}
                  onChange={(event) => setStartsAt(event.target.value)}
                />
              </div>
              <div>
                <label htmlFor="featured-add-end" className="field-label">
                  {t("featured.endsAt")}
                </label>
                <input
                  id="featured-add-end"
                  type="datetime-local"
                  dir="ltr"
                  className="field"
                  value={endsAt}
                  onChange={(event) => setEndsAt(event.target.value)}
                />
              </div>
            </div>
            <FieldError id="featured-add-error" message={addError ?? undefined} />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">{t("featured.timeHint")}</p>
              <button type="button" className="action min-h-11 px-4" disabled={adding} onClick={addItem}>
                {adding ? t("featured.adding") : t("featured.add")}
              </button>
            </div>
          </>
        )}
      </section>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card px-5 py-10 text-center text-sm text-muted-foreground">
          {t("featured.empty")}
        </p>
      ) : (
        <ul className="min-w-0 space-y-3">
          {items.map((item, index) => (
            <FeaturedRow
              key={`${item.id}-${item.startsAt}-${item.endsAt}-${item.kind}-${item.tournament.id}`}
              item={item}
              index={index}
              count={items.length}
              options={tournaments}
              locale={locale}
              calendar={calendar}
              disabled={reordering}
              onMove={move}
              errorText={errorText}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function FeaturedRow({
  item,
  index,
  count,
  options,
  locale,
  calendar,
  disabled,
  onMove,
  errorText,
}: {
  item: FeaturedAdminRow;
  index: number;
  count: number;
  options: FeaturedTournamentOption[];
  locale: Locale;
  calendar: Calendar;
  disabled: boolean;
  onMove: (index: number, direction: -1 | 1) => Promise<void>;
  errorText: (code: string | undefined) => string;
}) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();
  const [tournamentId, setTournamentId] = useState(item.tournament.id);
  const [kind, setKind] = useState<FeaturedKindValue>(item.kind);
  const [startsAt, setStartsAt] = useState(() => isoToTehranDateTimeInput(item.startsAt));
  const [endsAt, setEndsAt] = useState(() => isoToTehranDateTimeInput(item.endsAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentOption: FeaturedTournamentOption = {
    id: item.tournament.id,
    titleFa: item.tournament.titleFa,
    titleEn: item.tournament.titleEn,
    startsAt: item.tournament.startsAt,
  };
  const selectOptions = options.some((option) => option.id === item.tournament.id)
    ? options
    : [currentOption, ...options];

  async function save() {
    const startsIso = tehranDateTimeInputToIso(startsAt);
    const endsIso = tehranDateTimeInputToIso(endsAt);
    if (!startsIso || !endsIso) {
      setError(errorText("invalidDateTime"));
      return;
    }
    setBusy(true);
    setError(null);
    const result = await panelFetch(
      `/api/panel/admin/featured/${item.id}`,
      panelJsonInit("PATCH", { tournamentId, kind, startsAt: startsIso, endsAt: endsIso }),
    );
    setBusy(false);
    if (!result.ok) {
      const code = firstIssueCode(result);
      setError(errorText(code));
      toast({ tone: "error", title: errorText(code) });
      return;
    }
    toast({ tone: "success", title: t("saved") });
    router.refresh();
  }

  async function remove() {
    const result = await panelFetch(`/api/panel/admin/featured/${item.id}`, { method: "DELETE" });
    if (result.ok) {
      toast({ tone: "success", title: t("saved") });
      router.refresh();
      return;
    }
    const code = firstIssueCode(result);
    toast({ tone: "error", title: errorText(code) });
  }

  const title = localizedTitle(locale, item.tournament.titleFa, item.tournament.titleEn);

  return (
    <li className="min-w-0 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-bold" title={title}>
            {title}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("featured.window")}: {formatDateTime(new Date(item.startsAt), locale, calendar)} —{" "}
            {formatDateTime(new Date(item.endsAt), locale, calendar)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLES[item.status]}`}
          >
            {t(STATUS_KEYS[item.status])}
          </span>
          <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border bg-background px-2.5 py-0.5 text-xs font-bold">
            <MousePointerClick size={13} aria-hidden />
            {t("featured.clicks")}: {formatNumber(item.clicks, locale)}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 sm:col-span-2 xl:col-span-1">
          <label htmlFor={`featured-tournament-${item.id}`} className="field-label">
            {t("featured.tournament")}
          </label>
          <select
            id={`featured-tournament-${item.id}`}
            className="field"
            value={tournamentId}
            onChange={(event) => setTournamentId(event.target.value)}
          >
            {selectOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {localizedTitle(locale, option.titleFa, option.titleEn)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`featured-kind-${item.id}`} className="field-label">
            {t("featured.kind")}
          </label>
          <select
            id={`featured-kind-${item.id}`}
            className="field"
            value={kind}
            onChange={(event) => setKind(event.target.value as FeaturedKindValue)}
          >
            {FEATURED_KINDS.map((value) => (
              <option key={value} value={value}>
                {t(`featured.kinds.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`featured-start-${item.id}`} className="field-label">
            {t("featured.startsAt")}
          </label>
          <input
            id={`featured-start-${item.id}`}
            type="datetime-local"
            dir="ltr"
            className="field"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`featured-end-${item.id}`} className="field-label">
            {t("featured.endsAt")}
          </label>
          <input
            id={`featured-end-${item.id}`}
            type="datetime-local"
            dir="ltr"
            className="field"
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
          />
        </div>
      </div>
      <FieldError id={`featured-error-${item.id}`} message={error ?? undefined} />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="action min-h-11 px-4" disabled={busy} onClick={save}>
          {busy ? t("saving") : t("featured.saveItem")}
        </button>
        <button
          type="button"
          className="action-outline min-h-11 px-3"
          disabled={disabled || index === 0}
          onClick={() => void onMove(index, -1)}
        >
          <ArrowUp size={16} aria-hidden />
          {t("featured.moveUp")}
        </button>
        <button
          type="button"
          className="action-outline min-h-11 px-3"
          disabled={disabled || index === count - 1}
          onClick={() => void onMove(index, 1)}
        >
          <ArrowDown size={16} aria-hidden />
          {t("featured.moveDown")}
        </button>
        <Link
          href={`/tournaments/${item.tournament.slug}`}
          target="_blank"
          rel="noreferrer"
          className="action-outline min-h-11 px-3"
        >
          <ExternalLink size={16} aria-hidden />
          {t("featured.publicLink")}
        </Link>
        <ConfirmButton
          label={t("featured.remove")}
          message={t("featured.removeConfirm")}
          className="min-h-11 px-3 text-red-700 dark:text-red-400"
          onConfirm={remove}
        />
      </div>
    </li>
  );
}
