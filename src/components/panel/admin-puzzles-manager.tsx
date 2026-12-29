"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, Upload } from "lucide-react";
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
import type { PuzzleDurationUnitValue } from "@/modules/puzzles/schedule";
import { ConfirmButton } from "./confirm-button";
import { panelFetch, panelJsonInit } from "./panel-api";

export type AdminPuzzleStatus = "active" | "upcoming" | "ended";

export type AdminPuzzleRow = {
  id: string;
  title: string | null;
  moveCount: number;
  sortOrder: number;
  activeFrom: string;
  activeUntil: string | null;
  status: AdminPuzzleStatus;
  solvedCount: number;
};

type RejectedReason = "parseError" | "invalidFen" | "illegalMove" | "noPlayerMove";

type PgnImportReport = {
  totalGames: number;
  acceptedCount: number;
  rejectedCount: number;
  accepted: Array<{ gameNumber: number; title: string | null; moves: number }>;
  rejected: Array<{ gameNumber: number; reason: RejectedReason; detail?: string }>;
  startsAt: string | null;
  duration: { value: number; unit: PuzzleDurationUnitValue } | null;
};

type AdminPuzzlesManagerProps = {
  items: AdminPuzzleRow[];
  currentId: string | null;
  upcomingCount: number;
  upcomingWarning: boolean;
  upcomingThreshold: number;
  defaultDurationValue: number;
  defaultDurationUnit: PuzzleDurationUnitValue;
  locale: Locale;
  calendar: Calendar;
};

const DURATION_UNITS: PuzzleDurationUnitValue[] = ["HOURS", "DAYS"];

const KNOWN_ERROR_CODES = new Set([
  "unauthorized",
  "forbidden",
  "notFound",
  "validation",
  "required",
  "invalidDateTime",
  "invalidDuration",
  "invalidDurationUnit",
  "invalidMove",
  "noGames",
  "duplicateItems",
  "EMPTY",
  "TOO_LARGE",
  "UNSUPPORTED_TYPE",
  "INVALID_TEXT",
]);

const STATUS_KEYS: Record<
  AdminPuzzleStatus,
  "puzzles.statusActive" | "puzzles.statusUpcoming" | "puzzles.statusEnded"
> = {
  active: "puzzles.statusActive",
  upcoming: "puzzles.statusUpcoming",
  ended: "puzzles.statusEnded",
};

const STATUS_STYLES: Record<AdminPuzzleStatus, string> = {
  active: "border-primary/25 bg-soft text-primary",
  upcoming: "border-highlight/60 bg-highlight/20 text-foreground",
  ended: "border-border bg-background text-muted-foreground",
};

function firstIssueCode(result: { error?: string; issues?: Array<{ code: string }> }): string {
  return result.issues?.[0]?.code ?? result.error ?? "validation";
}

function inferDuration(
  activeFrom: string,
  activeUntil: string | null,
  fallbackValue: number,
  fallbackUnit: PuzzleDurationUnitValue,
): { value: number; unit: PuzzleDurationUnitValue } {
  if (!activeUntil) return { value: fallbackValue, unit: fallbackUnit };
  const diff = new Date(activeUntil).getTime() - new Date(activeFrom).getTime();
  if (!Number.isFinite(diff) || diff <= 0) return { value: fallbackValue, unit: fallbackUnit };
  if (diff % 86_400_000 === 0) {
    const days = diff / 86_400_000;
    if (Number.isInteger(days) && days >= 1 && days <= 8760) return { value: days, unit: "DAYS" };
  }
  const hours = Math.max(1, Math.round(diff / 3_600_000));
  if (hours >= 1 && hours <= 8760) return { value: hours, unit: "HOURS" };
  return { value: fallbackValue, unit: fallbackUnit };
}

export function AdminPuzzlesManager({
  items,
  currentId,
  upcomingCount,
  upcomingWarning,
  upcomingThreshold,
  defaultDurationValue,
  defaultDurationUnit,
  locale,
  calendar,
}: AdminPuzzlesManagerProps) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [report, setReport] = useState<PgnImportReport | null>(null);
  const [reordering, setReordering] = useState(false);

  function errorText(code: string | undefined): string {
    if (code && KNOWN_ERROR_CODES.has(code)) return t(`errors.${code}` as "errors.validation");
    return t("errors.validation");
  }

  async function uploadPgn() {
    if (!file) {
      setUploadError(errorText("required"));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError(errorText("TOO_LARGE"));
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    setUploading(true);
    setUploadError(null);
    setReport(null);
    try {
      const response = await fetch("/api/panel/admin/puzzles", { method: "POST", body: formData });
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; report?: PgnImportReport; error?: string; issues?: Array<{ code: string }> }
        | null;
      if (response.ok && body?.ok === true && body.report) {
        setReport(body.report);
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        toast({ tone: "success", title: t("puzzles.uploadDone") });
        if (body.report.acceptedCount > 0) router.refresh();
      } else {
        const code = firstIssueCode(body ?? {});
        setUploadError(errorText(code));
        toast({ tone: "error", title: errorText(code) });
      }
    } catch {
      setUploadError(errorText("validation"));
      toast({ tone: "error", title: errorText("validation") });
    } finally {
      setUploading(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (reordering || target < 0 || target >= items.length) return;
    const ids = items.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    setReordering(true);
    const result = await panelFetch("/api/panel/admin/puzzles/reorder", panelJsonInit("POST", { ids }));
    setReordering(false);
    if (result.ok) {
      router.refresh();
      return;
    }
    toast({ tone: "error", title: errorText(firstIssueCode(result)) });
  }

  return (
    <div className="min-w-0 space-y-5">
      {upcomingWarning && (
        <p
          role="status"
          className="rounded-xl border border-highlight/60 bg-highlight/20 p-4 text-sm font-bold"
        >
          {t("puzzles.upcomingWarning", {
            count: formatNumber(upcomingCount, locale),
            threshold: formatNumber(upcomingThreshold, locale),
          })}
        </p>
      )}

      <section
        className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5"
        aria-labelledby="puzzles-upload-title"
      >
        <h2 id="puzzles-upload-title" className="text-base font-bold">
          {t("puzzles.uploadTitle")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("puzzles.uploadHint")}</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="puzzles-pgn-file" className="field-label">
              {t("puzzles.fileLabel")}
            </label>
            <input
              ref={fileInputRef}
              id="puzzles-pgn-file"
              type="file"
              accept=".pgn,application/x-chess-pgn,text/plain"
              className="field file:me-3 file:rounded-md file:border-0 file:bg-soft file:px-3 file:py-1 file:text-sm file:font-bold file:text-primary"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setUploadError(null);
              }}
            />
          </div>
          <button type="button" className="action shrink-0" disabled={uploading} onClick={() => void uploadPgn()}>
            <Upload size={17} aria-hidden />
            {uploading ? t("puzzles.uploading") : t("puzzles.upload")}
          </button>
        </div>
        <FieldError id="puzzles-upload-error" message={uploadError ?? undefined} />

        {report && (
          <div className="mt-4 rounded-lg border bg-background p-4" aria-live="polite">
            <h3 className="text-sm font-bold">{t("puzzles.uploadReportTitle")}</h3>
            <p className="mt-1 text-sm">
              {t("puzzles.summary", {
                total: formatNumber(report.totalGames, locale),
                accepted: formatNumber(report.acceptedCount, locale),
                rejected: formatNumber(report.rejectedCount, locale),
              })}
            </p>
            {report.startsAt && report.duration && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("puzzles.startsAt")}:{" "}
                <time dateTime={report.startsAt}>
                  {formatDateTime(new Date(report.startsAt), locale, calendar)}
                </time>
                {" — "}
                {t("puzzles.duration")}: {formatNumber(report.duration.value, locale)}{" "}
                {report.duration.unit === "HOURS" ? t("puzzles.hours") : t("puzzles.days")}
              </p>
            )}
            {report.accepted.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-bold text-muted-foreground">{t("puzzles.acceptedTitle")}</p>
                <ul className="mt-1.5 space-y-1 text-sm">
                  {report.accepted.map((item) => (
                    <li key={`accepted-${item.gameNumber}`} className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">
                        {t("puzzles.gameLabel", { number: formatNumber(item.gameNumber, locale) })}
                      </span>
                      <span>{item.title ?? t("puzzles.untitled")}</span>
                      <span className="text-xs text-muted-foreground">
                        {t("puzzles.moves", { count: formatNumber(item.moves, locale) })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {report.rejected.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-bold text-red-700 dark:text-red-400">{t("puzzles.rejectedTitle")}</p>
                <ul className="mt-1.5 space-y-1 text-sm">
                  {report.rejected.map((item) => (
                    <li key={`rejected-${item.gameNumber}`} className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">
                        {t("puzzles.gameLabel", { number: formatNumber(item.gameNumber, locale) })}
                      </span>
                      <span>{t(`puzzles.rejections.${item.reason}` as "puzzles.rejections.parseError")}</span>
                      {item.detail && (
                        <code dir="ltr" className="rounded bg-soft px-1.5 py-0.5 text-xs">
                          {item.detail}
                        </code>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card px-5 py-10 text-center text-sm text-muted-foreground">
          {t("puzzles.empty")}
        </p>
      ) : (
        <ul className="min-w-0 space-y-3">
          {items.map((item, index) => (
            <PuzzleRow
              key={`${item.id}-${item.activeFrom}-${item.activeUntil ?? ""}`}
              item={item}
              index={index}
              count={items.length}
              isCurrent={item.id === currentId}
              defaultDurationValue={defaultDurationValue}
              defaultDurationUnit={defaultDurationUnit}
              disabled={reordering}
              locale={locale}
              calendar={calendar}
              onMove={move}
              errorText={errorText}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function PuzzleRow({
  item,
  index,
  count,
  isCurrent,
  defaultDurationValue,
  defaultDurationUnit,
  disabled,
  locale,
  calendar,
  onMove,
  errorText,
}: {
  item: AdminPuzzleRow;
  index: number;
  count: number;
  isCurrent: boolean;
  defaultDurationValue: number;
  defaultDurationUnit: PuzzleDurationUnitValue;
  disabled: boolean;
  locale: Locale;
  calendar: Calendar;
  onMove: (index: number, direction: -1 | 1) => Promise<void>;
  errorText: (code: string | undefined) => string;
}) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();
  const initialDuration = inferDuration(
    item.activeFrom,
    item.activeUntil,
    defaultDurationValue,
    defaultDurationUnit,
  );
  const [startsAt, setStartsAt] = useState(() => isoToTehranDateTimeInput(item.activeFrom));
  const [durationValue, setDurationValue] = useState(String(initialDuration.value));
  const [durationUnit, setDurationUnit] = useState<PuzzleDurationUnitValue>(initialDuration.unit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const startIso = tehranDateTimeInputToIso(startsAt);
    if (!startIso) {
      setError(errorText("invalidDateTime"));
      return;
    }
    const value = Number(durationValue);
    if (!Number.isInteger(value) || value < 1 || value > 8760) {
      setError(errorText("invalidDuration"));
      return;
    }
    setBusy(true);
    setError(null);
    const result = await panelFetch(
      `/api/panel/admin/puzzles/${item.id}`,
      panelJsonInit("PATCH", { activeFrom: startIso, durationValue: value, durationUnit }),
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
    const result = await panelFetch(`/api/panel/admin/puzzles/${item.id}`, { method: "DELETE" });
    if (result.ok) {
      toast({ tone: "success", title: t("saved") });
      router.refresh();
      return;
    }
    toast({ tone: "error", title: errorText(firstIssueCode(result)) });
  }

  const title = item.title?.trim() || t("puzzles.untitled");
  const windowEnd = item.activeUntil ? formatDateTime(new Date(item.activeUntil), locale, calendar) : "—";

  return (
    <li className="min-w-0 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-bold" title={title}>
            {title}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("puzzles.window")}: {formatDateTime(new Date(item.activeFrom), locale, calendar)} —{" "}
            {windowEnd}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isCurrent && (
            <span className="inline-flex min-h-7 items-center rounded-full border border-primary/25 bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">
              {t("puzzles.current")}
            </span>
          )}
          <span
            className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLES[item.status]}`}
          >
            {t(STATUS_KEYS[item.status])}
          </span>
          <span className="inline-flex min-h-7 items-center rounded-full border bg-background px-2.5 py-0.5 text-xs font-bold">
            {t("puzzles.solved", { count: formatNumber(item.solvedCount, locale) })}
          </span>
          <span className="inline-flex min-h-7 items-center rounded-full border bg-background px-2.5 py-0.5 text-xs font-bold">
            {t("puzzles.moves", { count: formatNumber(item.moveCount, locale) })}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 sm:col-span-2">
          <label htmlFor={`puzzle-start-${item.id}`} className="field-label">
            {t("puzzles.startsAt")}
          </label>
          <input
            id={`puzzle-start-${item.id}`}
            type="datetime-local"
            dir="ltr"
            className="field"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`puzzle-duration-${item.id}`} className="field-label">
            {t("puzzles.duration")}
          </label>
          <input
            id={`puzzle-duration-${item.id}`}
            type="number"
            min={1}
            max={8760}
            step={1}
            dir="ltr"
            className="field"
            value={durationValue}
            onChange={(event) => setDurationValue(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`puzzle-unit-${item.id}`} className="field-label">
            {t("puzzles.durationUnit")}
          </label>
          <select
            id={`puzzle-unit-${item.id}`}
            className="field"
            value={durationUnit}
            onChange={(event) => setDurationUnit(event.target.value as PuzzleDurationUnitValue)}
          >
            {DURATION_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {unit === "HOURS" ? t("puzzles.hours") : t("puzzles.days")}
              </option>
            ))}
          </select>
        </div>
      </div>
      <FieldError id={`puzzle-error-${item.id}`} message={error ?? undefined} />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="action min-h-11 px-4" disabled={busy} onClick={() => void save()}>
          {busy ? t("saving") : t("puzzles.saveSchedule")}
        </button>
        <button
          type="button"
          className="action-outline min-h-11 px-3"
          disabled={disabled || index === 0}
          onClick={() => void onMove(index, -1)}
        >
          <ArrowUp size={16} aria-hidden />
          {t("puzzles.moveUp")}
        </button>
        <button
          type="button"
          className="action-outline min-h-11 px-3"
          disabled={disabled || index === count - 1}
          onClick={() => void onMove(index, 1)}
        >
          <ArrowDown size={16} aria-hidden />
          {t("puzzles.moveDown")}
        </button>
        <Link
          href={`/panel/admin/puzzles/${item.id}/preview`}
          target="_blank"
          rel="noreferrer"
          className="action-outline min-h-11 px-3"
        >
          <Eye size={16} aria-hidden />
          {t("puzzles.preview")}
        </Link>
        <ConfirmButton
          label={t("puzzles.delete")}
          message={t("puzzles.deleteConfirm")}
          className="min-h-11 px-3 text-red-700 dark:text-red-400"
          onConfirm={remove}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("puzzles.timeHint")}</p>
    </li>
  );
}
