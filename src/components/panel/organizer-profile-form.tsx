"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { FieldError } from "@/components/profile/field-error";
import { useToast } from "@/components/toast";
import { UPLOAD_ACCEPT } from "@/lib/uploads";
import { organizerProfileInputSchema } from "@/modules/panel/schemas";
import { panelFetch, panelJsonInit } from "./panel-api";

type Values = {
  nameFa: string;
  nameEn: string;
  bio: string;
  contactPhone: string;
  contactTelegram: string;
};

export function OrganizerProfileForm({
  initial, logoFileId, publicHref,
}: {
  initial: Values;
  logoFileId: string | null;
  publicHref: string | null;
}) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const form = useForm<Values>({ defaultValues: initial });
  const { register, getValues, setError, formState: { errors } } = form;

  async function submit() {
    const values = getValues();
    const parsed = organizerProfileInputSchema.safeParse({
      nameFa: values.nameFa,
      nameEn: values.nameEn || null,
      bio: values.bio || null,
      contactPhone: values.contactPhone || null,
      contactTelegram: values.contactTelegram || null,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "");
        if (field) setError(field as keyof Values, { type: "validate", message: t("errors.required") });
      }
      return;
    }
    setBusy(true);
    const result = await panelFetch("/api/panel/organizer-profile", panelJsonInit("PATCH", parsed.data));
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: t("saved") });
      router.refresh();
    } else {
      toast({ tone: "error", title: result.error ? t(`errors.${result.error}` as "errors.validation") : t("saveFailed") });
    }
  }

  async function uploadLogo() {
    const input = document.getElementById("organizer-logo") as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) {
      toast({ tone: "error", title: t("errors.required") });
      return;
    }
    setLogoBusy(true);
    const body = new FormData();
    body.append("file", file);
    const result = await panelFetch("/api/panel/organizer-profile", { method: "POST", body });
    setLogoBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: t("saved") });
      router.refresh();
    } else {
      const code = result.issues?.[0]?.code ?? result.error ?? "validation";
      toast({ tone: "error", title: t(`errors.${code}` as "errors.validation") });
    }
  }

  const fieldError = (name: keyof Values) => errors[name]?.message as string | undefined;

  return (
    <div className="space-y-5">
      <form className="grid gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5" onSubmit={(e) => e.preventDefault()} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="org-nameFa" className="field-label">{t("organizerProfile.nameFa")}</label>
            <input id="org-nameFa" className="field" {...register("nameFa")} aria-invalid={fieldError("nameFa") ? "true" : undefined} />
            <FieldError id="org-nameFa-error" message={fieldError("nameFa")} />
          </div>
          <div>
            <label htmlFor="org-nameEn" className="field-label">{t("organizerProfile.nameEn")}</label>
            <input id="org-nameEn" dir="ltr" className="field" {...register("nameEn")} />
          </div>
        </div>
        <div>
          <label htmlFor="org-bio" className="field-label">{t("organizerProfile.bio")}</label>
          <textarea id="org-bio" rows={4} className="field min-h-28" {...register("bio")} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="org-phone" className="field-label">{t("organizerProfile.contactPhone")}</label>
            <input id="org-phone" dir="ltr" className="field" {...register("contactPhone")} />
          </div>
          <div>
            <label htmlFor="org-telegram" className="field-label">{t("organizerProfile.contactTelegram")}</label>
            <input id="org-telegram" dir="ltr" className="field" {...register("contactTelegram")} />
          </div>
        </div>
        <div>
          <button type="button" className="action" disabled={busy} onClick={submit}>
            {busy ? t("saving") : t("save")}
          </button>
        </div>
      </form>

      <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-5" aria-labelledby="org-logo-title">
        <h2 id="org-logo-title" className="font-bold">{t("organizerProfile.logo")}</h2>
        {logoFileId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/files/${logoFileId}`} alt={t("organizerProfile.currentLogo")} width={160} height={80} className="mt-3 h-auto max-h-32 w-auto max-w-full rounded-md border object-contain" />
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{t("empty")}</p>
        )}
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <div className="min-w-52 flex-1">
            <label htmlFor="organizer-logo" className="field-label">{t("organizerProfile.uploadLogo")}</label>
            <input id="organizer-logo" type="file" accept={UPLOAD_ACCEPT} className="field" />
          </div>
          <button type="button" className="action-outline" disabled={logoBusy} onClick={uploadLogo}>
            {logoBusy ? t("saving") : t("organizerProfile.uploadLogo")}
          </button>
        </div>
        {publicHref && (
          <p className="mt-4 text-sm">
            <a href={publicHref} className="font-bold text-primary hover:underline">
              {t("organizerProfile.publicPage")}
            </a>
          </p>
        )}
      </section>
    </div>
  );
}
