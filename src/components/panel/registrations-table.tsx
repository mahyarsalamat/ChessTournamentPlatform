"use client";

import { useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { formatDateTime } from "@/lib/dates";
import type { Calendar } from "@/lib/dates";
import { formatToman } from "@/lib/money";
import type { Locale } from "@/lib/i18n/routing";
import type { PanelRegistrationRow as PanelRegistrationRowBase } from "@/modules/panel/registrations";

type PanelRegistrationRow = Omit<PanelRegistrationRowBase, "createdAt"> & { createdAt: string };

type RegistrationsTableProps = {
  tournamentId: string;
  rows: PanelRegistrationRow[];
  sections: { id: string; nameFa: string; nameEn: string | null }[];
  filters: { sectionId: string | null; status: string | null; q: string };
  locale: Locale;
  calendar: Calendar;
  basePath: string;
};

const STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "CANCELED", "EXPIRED"] as const;

export function RegistrationsTable({ tournamentId, rows, sections, filters, locale, calendar, basePath }: RegistrationsTableProps) {
  const t = useTranslations("panel");
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<PanelRegistrationRow | null>(null);
  const [q, setQ] = useState(filters.q);
  const [sectionId, setSectionId] = useState(filters.sectionId ?? "");
  const [status, setStatus] = useState(filters.status ?? "");

  function applyFilters() {
    const params = new URLSearchParams();
    if (sectionId) params.set("section", sectionId);
    if (status) params.set("status", status);
    if (q.trim()) params.set("q", q.trim());
    const text = params.toString();
    router.push(text ? `${basePath}?${text}` : basePath);
  }

  function openDetail(row: PanelRegistrationRow) {
    setSelected(row);
    dialogRef.current?.showModal();
  }

  const exportParams = new URLSearchParams();
  if (filters.sectionId) exportParams.set("section", filters.sectionId);
  if (filters.status) exportParams.set("status", filters.status);
  if (filters.q) exportParams.set("q", filters.q);
  exportParams.set("locale", locale);
  const exportHref = `/api/panel/tournaments/${tournamentId}/registrations/export?${exportParams.toString()}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-44 flex-1">
          <label htmlFor="reg-search" className="field-label">{t("search")}</label>
          <input
            id="reg-search"
            className="field"
            value={q}
            placeholder={t("searchPlaceholder")}
            onChange={(event) => setQ(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyFilters();
            }}
          />
        </div>
        <div>
          <label htmlFor="reg-section" className="field-label">{t("registrations.section")}</label>
          <select id="reg-section" className="field" value={sectionId} onChange={(event) => setSectionId(event.target.value)}>
            <option value="">{t("registrations.allSections")}</option>
            {sections.map((section) => (
              <option key={section.id} value={section.id}>
                {locale === "fa" ? section.nameFa : (section.nameEn ?? section.nameFa)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="reg-status" className="field-label">{t("registrations.status")}</label>
          <select id="reg-status" className="field" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{t("registrations.allStatuses")}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`status.${value}` as "status.CONFIRMED")}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="action-outline" onClick={applyFilters}>
          {t("search")}
        </button>
        <a href={exportHref} className="action-outline">
          <Download size={17} aria-hidden />
          {t("registrations.exportCsv")}
        </a>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
        <table className="w-full min-w-[44rem] text-start text-sm">
          <thead>
            <tr className="border-b bg-soft/60 text-muted-foreground">
              <th scope="col" className="px-3 py-3 font-bold">{t("registrations.name")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("registrations.section")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("registrations.fee")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("registrations.dorm")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("registrations.status")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("registrations.date")}</th>
              <th scope="col" className="px-3 py-3 font-bold">{t("details")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b last:border-b-0">
                <td className="px-3 py-3">
                  <span className="font-bold">{row.name}</span>{" "}
                  <span className="text-muted-foreground" dir="ltr">@{row.username}</span>
                </td>
                <td className="px-3 py-3">{locale === "fa" ? row.sectionNameFa : (row.sectionNameEn ?? row.sectionNameFa)}</td>
                <td className="px-3 py-3">{formatToman(row.feeToman, locale)}</td>
                <td className="px-3 py-3">{row.dormNameFa ?? "—"}</td>
                <td className="px-3 py-3">
                  <span className="inline-flex rounded-full bg-soft px-2 py-0.5 text-xs font-bold text-primary">
                    {t(`status.${row.status}` as "status.CONFIRMED")}
                  </span>
                </td>
                <td className="px-3 py-3">{formatDateTime(new Date(row.createdAt), locale, calendar)}</td>
                <td className="px-3 py-3">
                  <button type="button" className="action-outline min-h-11 px-3 text-xs" onClick={() => openDetail(row)}>
                    {t("details")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="px-4 py-10 text-center">
            <p className="font-bold">{t("registrations.emptyTitle")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t("registrations.emptyText")}</p>
          </div>
        )}
      </div>

      <dialog
        ref={dialogRef}
        className="w-[min(94vw,32rem)] rounded-xl border bg-card p-0 text-foreground shadow-[0_16px_48px_#10251a33] backdrop:bg-black/40"
        aria-label={t("registrations.detailTitle")}
      >
        {selected && (
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold">{t("registrations.detailTitle")}</h2>
              <button type="button" className="control" aria-label={t("close")} onClick={() => dialogRef.current?.close()}>
                <X size={19} aria-hidden />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-sm leading-6">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.name")}</dt><dd className="font-bold">{selected.name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.username")}</dt><dd dir="ltr">{selected.username}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.section")}</dt><dd>{locale === "fa" ? selected.sectionNameFa : (selected.sectionNameEn ?? selected.sectionNameFa)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.fee")}</dt><dd>{formatToman(selected.feeToman, locale)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.dorm")}</dt><dd>{selected.dormNameFa ?? "—"} {selected.dormFeeToman > 0 ? `· ${formatToman(selected.dormFeeToman, locale)}` : ""}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.total")}</dt><dd className="font-bold">{formatToman(selected.totalToman, locale)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.status")}</dt><dd>{t(`status.${selected.status}` as "status.CONFIRMED")}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.date")}</dt><dd>{formatDateTime(new Date(selected.createdAt), locale, calendar)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("registrations.nationalId")}</dt><dd dir="ltr">{selected.nationalId || "—"}</dd></div>
            </dl>
            {Object.keys(selected.snapshot).length > 0 && (
              <div className="mt-5 border-t pt-4">
                <h3 className="mb-2 text-sm font-bold">{t("registrations.detailTitle")}</h3>
                <dl className="space-y-1.5 text-sm">
                  {Object.entries(selected.snapshot).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-3">
                      <dt className="text-muted-foreground" dir="ltr">{key}</dt>
                      <dd className="min-w-0 truncate font-bold" dir="ltr">{typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : JSON.stringify(value)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
