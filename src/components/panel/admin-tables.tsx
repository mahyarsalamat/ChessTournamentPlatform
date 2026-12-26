"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { useToast } from "@/components/toast";
import { formatDateTime, type Calendar } from "@/lib/dates";
import { formatToman } from "@/lib/money";
import type { Locale } from "@/lib/i18n/routing";
import { formatNumber, normalizeDigits } from "@/lib/numbers";
import { ConfirmButton } from "./confirm-button";
import { panelFetch, panelJsonInit } from "./panel-api";

export type AdminUserRow = {
  id: string;
  username: string;
  phone: string | null;
  email: string | null;
  role: "PLAYER" | "ORGANIZER" | "ADMIN";
  createdAt: string;
  profile: { firstName: string | null; lastName: string | null } | null;
  organizer: { id: string; slug: string; defaultCommissionPercent: number } | null;
  wallet: { balanceToman: number } | null;
};

export function AdminUsersTable({ users, locale, calendar }: { users: AdminUserRow[]; locale: Locale; calendar: Calendar }) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();

  async function saveRole(userId: string, role: AdminUserRow["role"]) {
    const result = await panelFetch(`/api/panel/admin/users/${userId}`, panelJsonInit("PATCH", { role }));
    if (result.ok) {
      toast({ tone: "success", title: t("saved") });
      router.refresh();
    } else {
      const code = result.error ?? "validation";
      toast({ tone: "error", title: t(`errors.${code}` as "errors.validation") });
    }
  }

  async function saveCommission(organizerId: string, raw: string) {
    const percent = Number(normalizeDigits(raw.trim()));
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      toast({ tone: "error", title: t("errors.validation") });
      return;
    }
    const result = await panelFetch(`/api/panel/admin/organizers/${organizerId}/commission`, panelJsonInit("PATCH", { percent }));
    if (result.ok) {
      toast({ tone: "success", title: t("saved") });
      router.refresh();
    } else {
      toast({ tone: "error", title: t("saveFailed") });
    }
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
      <table className="w-full min-w-[48rem] text-start text-sm">
        <thead>
          <tr className="border-b bg-soft/60 text-muted-foreground">
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.username")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.name")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.contact")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.role")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.defaultCommission")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.walletBalance")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.joined")}</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              locale={locale}
              calendar={calendar}
              onSaveRole={saveRole}
              onSaveCommission={saveCommission}
            />
          ))}
        </tbody>
      </table>
      {users.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}
    </div>
  );
}

function UserRow({
  user, locale, calendar, onSaveRole, onSaveCommission,
}: {
  user: AdminUserRow;
  locale: Locale;
  calendar: Calendar;
  onSaveRole: (userId: string, role: AdminUserRow["role"]) => Promise<void>;
  onSaveCommission: (organizerId: string, raw: string) => Promise<void>;
}) {
  const t = useTranslations("panel");
  const [role, setRole] = useState<AdminUserRow["role"]>(user.role);
  const [commission, setCommission] = useState(user.organizer ? String(user.organizer.defaultCommissionPercent) : "");
  const name = [user.profile?.firstName, user.profile?.lastName].filter(Boolean).join(" ");
  return (
    <tr className="border-b align-top last:border-b-0">
      <td className="px-3 py-3 font-bold" dir="ltr">{user.username}</td>
      <td className="px-3 py-3">{name || "—"}</td>
      <td className="px-3 py-3" dir="ltr">{[user.phone, user.email].filter(Boolean).join(" · ") || "—"}</td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor={`role-${user.id}`}>{t("admin.role")}</label>
          <select id={`role-${user.id}`} className="field min-h-11 w-36" value={role} onChange={(e) => setRole(e.target.value as AdminUserRow["role"])}>
            <option value="PLAYER">{t("role.PLAYER")}</option>
            <option value="ORGANIZER">{t("role.ORGANIZER")}</option>
            <option value="ADMIN">{t("role.ADMIN")}</option>
          </select>
          <button
            type="button"
            className="action-outline min-h-11 px-3 text-xs"
            disabled={role === user.role}
            onClick={() => onSaveRole(user.id, role)}
          >
            {t("save")}
          </button>
        </div>
      </td>
      <td className="px-3 py-3">
        {user.organizer ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="sr-only" htmlFor={`commission-${user.id}`}>{t("admin.defaultCommission")}</label>
            <input
              id={`commission-${user.id}`}
              className="field min-h-11 w-24"
              dir="ltr"
              inputMode="numeric"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
            />
            <button
              type="button"
              className="action-outline min-h-11 px-3 text-xs"
              disabled={commission === String(user.organizer.defaultCommissionPercent)}
              onClick={() => onSaveCommission(user.organizer!.id, commission)}
            >
              {t("save")}
            </button>
          </div>
        ) : (
          "—"
        )}
      </td>
      <td className="px-3 py-3">{user.wallet ? formatToman(user.wallet.balanceToman, locale) : formatToman(0, locale)}</td>
      <td className="px-3 py-3">{formatDateTime(new Date(user.createdAt), locale, calendar)}</td>
    </tr>
  );
}

export type AdminTournamentRow = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string | null;
  status: "DRAFT" | "PUBLISHED" | "CANCELED";
  startsAt: string;
  commissionPercentOverride: number | null;
  organizer: { id: string; slug: string; nameFa: string; defaultCommissionPercent: number };
  confirmedCount: number;
};

export function AdminTournamentsTable({ tournaments, locale, calendar }: { tournaments: AdminTournamentRow[]; locale: Locale; calendar: Calendar }) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();

  async function patch(id: string, body: Record<string, unknown>, successMessage?: string) {
    const result = await panelFetch(`/api/panel/admin/tournaments/${id}`, panelJsonInit("PATCH", body));
    if (result.ok) {
      toast({ tone: "success", title: successMessage ?? t("saved") });
      router.refresh();
    } else {
      const code = result.error ?? "validation";
      toast({ tone: "error", title: t(`errors.${code}` as "errors.validation") });
    }
  }

  async function saveOverride(id: string, raw: string) {
    const cleaned = normalizeDigits(raw.trim());
    if (cleaned === "") {
      await patch(id, { percent: null });
      return;
    }
    const percent = Number(cleaned);
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      toast({ tone: "error", title: t("errors.validation") });
      return;
    }
    await patch(id, { percent });
  }

  async function remove(id: string) {
    const result = await panelFetch(`/api/panel/admin/tournaments/${id}`, { method: "DELETE" });
    if (result.ok) {
      toast({ tone: "success", title: t("saved") });
      router.refresh();
    } else {
      const code = result.error ?? "validation";
      toast({ tone: "error", title: code === "hasConfirmedRegistrations" ? t("admin.deleteBlocked") : t(`errors.${code}` as "errors.validation") });
    }
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
      <table className="w-full min-w-[52rem] text-start text-sm">
        <thead>
          <tr className="border-b bg-soft/60 text-muted-foreground">
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.tournament")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.organizer")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("status.DRAFT")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.commissionOverride")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.confirmedRegistrations")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("actions")}</th>
          </tr>
        </thead>
        <tbody>
          {tournaments.map((tournament) => (
            <TournamentRow
              key={tournament.id}
              tournament={tournament}
              locale={locale}
              calendar={calendar}
              onSaveOverride={saveOverride}
              onUnpublish={(id) => patch(id, { action: "unpublish" })}
              onDelete={remove}
            />
          ))}
        </tbody>
      </table>
      {tournaments.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}
    </div>
  );
}

function TournamentRow({
  tournament, locale, calendar, onSaveOverride, onUnpublish, onDelete,
}: {
  tournament: AdminTournamentRow;
  locale: Locale;
  calendar: Calendar;
  onSaveOverride: (id: string, raw: string) => Promise<void>;
  onUnpublish: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const t = useTranslations("panel");
  const [override, setOverride] = useState(tournament.commissionPercentOverride === null ? "" : String(tournament.commissionPercentOverride));
  const title = locale === "fa" ? tournament.titleFa : (tournament.titleEn ?? tournament.titleFa);
  return (
    <tr className="border-b align-top last:border-b-0">
      <td className="px-3 py-3">
        <span className="font-bold">{title}</span>
        <span className="block text-xs text-muted-foreground">{formatDateTime(new Date(tournament.startsAt), locale, calendar)}</span>
      </td>
      <td className="px-3 py-3">{tournament.organizer.nameFa}</td>
      <td className="px-3 py-3">
        <span className="inline-flex rounded-full bg-soft px-2 py-0.5 text-xs font-bold text-primary">{t(`status.${tournament.status}` as "status.PUBLISHED")}</span>
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor={`override-${tournament.id}`}>{t("admin.commissionOverride")}</label>
          <input
            id={`override-${tournament.id}`}
            className="field min-h-11 w-20"
            dir="ltr"
            inputMode="numeric"
            placeholder={`${tournament.organizer.defaultCommissionPercent}%`}
            value={override}
            onChange={(e) => setOverride(e.target.value)}
          />
          <button type="button" className="action-outline min-h-11 px-3 text-xs" onClick={() => onSaveOverride(tournament.id, override)}>
            {t("save")}
          </button>
        </div>
        <span className="mt-1 block text-xs text-muted-foreground">
          {tournament.commissionPercentOverride === null
            ? `${t("admin.commissionNone")} (${formatNumber(tournament.organizer.defaultCommissionPercent, locale)}%)`
            : `${formatNumber(tournament.commissionPercentOverride, locale)}%`}
        </span>
      </td>
      <td className="px-3 py-3">{formatNumber(tournament.confirmedCount, locale)}</td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap gap-1.5">
          {tournament.status === "PUBLISHED" && (
            <ConfirmButton label={t("admin.unpublish")} message={t("admin.deleteConfirm")} className="min-h-11 px-3 text-xs" onConfirm={() => onUnpublish(tournament.id)} />
          )}
          <ConfirmButton
            label={t("admin.deleteTournament")}
            message={t("admin.deleteConfirm")}
            className="min-h-11 px-3 text-xs text-red-700 dark:text-red-400"
            onConfirm={() => onDelete(tournament.id)}
          />
        </div>
      </td>
    </tr>
  );
}

export type AdminRegistrationRow = {
  id: string;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "CANCELED" | "EXPIRED";
  totalToman: number;
  entryFeeToman: number;
  dormFeeToman: number;
  createdAt: string;
  user: { id: string; username: string };
  tournament: { id: string; slug: string; titleFa: string; titleEn: string | null; organizer: { id: string; slug: string; nameFa: string } };
  section: { nameFa: string; nameEn: string | null };
};

export function AdminRegistrationsTable({ registrations, locale, calendar }: { registrations: AdminRegistrationRow[]; locale: Locale; calendar: Calendar }) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();

  async function refund(id: string) {
    const result = await panelFetch(`/api/panel/admin/registrations/${id}/refund`, { method: "POST" });
    if (result.ok) {
      toast({ tone: "success", title: t("admin.refunded") });
      router.refresh();
    } else {
      const code = result.error ?? "validation";
      toast({ tone: "error", title: code === "alreadyCanceled" ? t("admin.alreadyRefunded") : t(`errors.${code}` as "errors.validation") });
    }
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
      <table className="w-full min-w-[52rem] text-start text-sm">
        <thead>
          <tr className="border-b bg-soft/60 text-muted-foreground">
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.username")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("admin.tournament")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("registrations.section")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("registrations.total")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("registrations.status")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("registrations.date")}</th>
            <th scope="col" className="px-3 py-3 font-bold">{t("actions")}</th>
          </tr>
        </thead>
        <tbody>
          {registrations.map((registration) => {
            const title = locale === "fa" ? registration.tournament.titleFa : (registration.tournament.titleEn ?? registration.tournament.titleFa);
            return (
              <tr key={registration.id} className="border-b align-top last:border-b-0">
                <td className="px-3 py-3 font-bold" dir="ltr">{registration.user.username}</td>
                <td className="px-3 py-3">
                  <span className="font-bold">{title}</span>
                  <span className="block text-xs text-muted-foreground">{registration.tournament.organizer.nameFa}</span>
                </td>
                <td className="px-3 py-3">{locale === "fa" ? registration.section.nameFa : (registration.section.nameEn ?? registration.section.nameFa)}</td>
                <td className="px-3 py-3">{formatToman(registration.totalToman, locale)}</td>
                <td className="px-3 py-3">
                  <span className="inline-flex rounded-full bg-soft px-2 py-0.5 text-xs font-bold text-primary">
                    {t(`status.${registration.status}` as "status.CONFIRMED")}
                  </span>
                </td>
                <td className="px-3 py-3">{formatDateTime(new Date(registration.createdAt), locale, calendar)}</td>
                <td className="px-3 py-3">
                  {registration.status !== "CANCELED" && registration.status !== "EXPIRED" && (
                    <ConfirmButton
                      label={t("admin.refund")}
                      message={t("admin.refundConfirm")}
                      className="min-h-11 px-3 text-xs text-red-700 dark:text-red-400"
                      onConfirm={() => refund(registration.id)}
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {registrations.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}
    </div>
  );
}

type AdjustmentValues = { userId: string; amountToman: string; reason: string };

export function WalletAdjustmentForm({ users }: { users: { id: string; username: string }[] }) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const form = useForm<AdjustmentValues>({ defaultValues: { userId: "", amountToman: "", reason: "" } });
  const { register, getValues, setError, formState: { errors } } = form;

  async function submit() {
    const values = getValues();
    const amount = Number(normalizeDigits(values.amountToman.trim().replace(/,/g, "")));
    if (!values.userId) {
      setError("userId", { type: "validate", message: t("errors.required") });
      return;
    }
    if (!Number.isSafeInteger(amount) || amount === 0) {
      setError("amountToman", { type: "validate", message: t("errors.amountZero") });
      return;
    }
    if (!values.reason.trim()) {
      setError("reason", { type: "validate", message: t("errors.required") });
      return;
    }
    setBusy(true);
    const result = await panelFetch("/api/panel/admin/wallet-adjustments", panelJsonInit("POST", {
      userId: values.userId,
      amountToman: amount,
      reason: values.reason.trim(),
    }));
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: t("admin.adjustmentDone") });
      form.reset({ userId: "", amountToman: "", reason: "" });
      router.refresh();
    } else {
      const code = result.error ?? "validation";
      toast({ tone: "error", title: t(`errors.${code}` as "errors.validation") });
    }
  }

  return (
    <form className="grid gap-3 sm:grid-cols-[1fr_12rem_1fr_auto] sm:items-end" onSubmit={(e) => e.preventDefault()} noValidate>
      <div>
        <label htmlFor="adj-user" className="field-label">{t("admin.adjustmentUser")}</label>
        <select id="adj-user" className="field" {...register("userId")} aria-invalid={errors.userId ? "true" : undefined}>
          <option value="">—</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>{user.username}</option>
          ))}
        </select>
        {errors.userId && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.userId.message}</p>}
      </div>
      <div>
        <label htmlFor="adj-amount" className="field-label">{t("admin.adjustmentAmount")}</label>
        <input id="adj-amount" dir="ltr" inputMode="numeric" className="field" {...register("amountToman")} aria-invalid={errors.amountToman ? "true" : undefined} />
        {errors.amountToman && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.amountToman.message}</p>}
      </div>
      <div>
        <label htmlFor="adj-reason" className="field-label">{t("admin.adjustmentReason")}</label>
        <input id="adj-reason" className="field" {...register("reason")} aria-invalid={errors.reason ? "true" : undefined} />
        {errors.reason && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.reason.message}</p>}
      </div>
      <button type="button" className="action" disabled={busy} onClick={submit}>
        {busy ? t("saving") : t("admin.adjustmentSubmit")}
      </button>
    </form>
  );
}
