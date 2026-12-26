"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useToast } from "@/components/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Locale } from "@/lib/i18n/routing";
import { navigateFullPage } from "@/lib/navigation";
import { preferencesSchema, type PreferencesValues, type ProfileSection } from "@/modules/profiles/schemas";
import type { OwnerProfile } from "@/modules/profiles/service";
import { FieldError } from "./field-error";
import { applyApiIssues } from "./form-errors";
import { profileLoginUrl, submitProfileSection } from "./profile-api";

type PreferencesForm = { notificationsEnabled: boolean };
const PREFERENCES_FIELDS = ["notificationsEnabled"] as const;

type PreferencesSectionProps = {
  initial: Pick<OwnerProfile, "notificationsEnabled">;
  locale: Locale;
  onDirtyChange: (section: ProfileSection, dirty: boolean) => void;
};

export function PreferencesSection({ initial, locale, onDirtyChange }: PreferencesSectionProps) {
  const t = useTranslations("profile");
  const { toast } = useToast();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<PreferencesForm>({
    defaultValues: { notificationsEnabled: initial.notificationsEnabled },
  });

  const notificationsEnabled = useWatch({ control, name: "notificationsEnabled" });

  useEffect(() => {
    onDirtyChange("preferences", isDirty);
  }, [isDirty, onDirtyChange]);

  async function onSubmit(raw: PreferencesForm) {
    const parsed = preferencesSchema.safeParse(raw);
    if (!parsed.success) {
      setError("notificationsEnabled", { type: "validate", message: t("validation.preferencesInvalid") });
      toast({ tone: "error", title: t("saveError") });
      return;
    }

    const result = await submitProfileSection("preferences", raw);
    if (result.ok) {
      const saved = result.values as PreferencesValues;
      reset({ notificationsEnabled: saved.notificationsEnabled });
      toast({ tone: "success", title: t("saved") });
      return;
    }
    if (result.status === 401) {
      toast({ tone: "error", title: t("sessionExpired") });
      navigateFullPage(profileLoginUrl(locale));
      return;
    }
    if (result.status === 400 && result.issues) {
      applyApiIssues(result.issues, PREFERENCES_FIELDS, setError, (code) => t(`validation.${code}`));
    }
    toast({ tone: "error", title: result.status === 0 ? t("networkError") : t("saveError") });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Card className="gap-6 py-6 shadow-[0_8px_32px_#10251a08]">
        <CardHeader className="justify-items-start gap-1.5 px-5 text-start sm:px-7">
          <CardTitle className="text-xl">{t("preferencesTitle")}</CardTitle>
          <CardDescription className="text-sm">{t("preferencesDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="px-5 sm:px-7">
          <label
            htmlFor="profile-notifications"
            className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-md border bg-background px-4 py-3"
          >
            <span>
              <span className="block text-sm font-bold">{t("notifications")}</span>
              <span id="profile-notifications-hint" className="block text-sm text-muted-foreground">
                {t("notificationsHint")}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="text-xs text-muted-foreground" aria-hidden>
                {notificationsEnabled ? t("notificationsOn") : t("notificationsOff")}
              </span>
              <span className="relative inline-flex">
                <input
                  id="profile-notifications"
                  type="checkbox"
                  role="switch"
                  className="peer sr-only"
                  aria-describedby="profile-notifications-hint"
                  aria-invalid={errors.notificationsEnabled ? "true" : undefined}
                  {...register("notificationsEnabled")}
                />
                <span
                  aria-hidden
                  className="flex h-7 w-12 items-center justify-start rounded-full bg-border p-0.5 transition-colors peer-checked:justify-end peer-checked:bg-primary peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
                >
                  <span className="block size-6 rounded-full bg-white shadow-sm" />
                </span>
              </span>
            </span>
          </label>
          <FieldError id="profile-notifications-error" message={errors.notificationsEnabled?.message} />

          <div className="mt-6 flex justify-end border-t pt-5">
            <button
              type="submit"
              className="action min-w-28"
              disabled={isSubmitting || !isDirty}
              aria-label={t("saveAria", { section: t("preferencesTitle") })}
            >
              {isSubmitting ? t("saving") : t("save")}
            </button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
