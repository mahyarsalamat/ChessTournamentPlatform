"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useToast } from "@/components/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Locale } from "@/lib/i18n/routing";
import { navigateFullPage } from "@/lib/navigation";
import { chessSchema, type ChessValues, type ProfileSection } from "@/modules/profiles/schemas";
import type { OwnerProfile } from "@/modules/profiles/service";
import { FieldError } from "./field-error";
import { applyApiIssues, applyZodIssues } from "./form-errors";
import { profileLoginUrl, submitProfileSection } from "./profile-api";

type ChessForm = {
  fideId: string;
  ratingClassical: string;
  ratingRapid: string;
  ratingBlitz: string;
  clubs: string;
};

const CHESS_FIELDS = ["fideId", "ratingClassical", "ratingRapid", "ratingBlitz", "clubs"] as const;

type ChessSectionProps = {
  initial: Pick<OwnerProfile, "fideId" | "ratingClassical" | "ratingRapid" | "ratingBlitz" | "clubs">;
  locale: Locale;
  onDirtyChange: (section: ProfileSection, dirty: boolean) => void;
};

function ratingToInput(value: number | null): string {
  return value === null ? "" : String(value);
}

export function ChessSection({ initial, locale, onDirtyChange }: ChessSectionProps) {
  const t = useTranslations("profile");
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ChessForm>({
    defaultValues: {
      fideId: initial.fideId ?? "",
      ratingClassical: ratingToInput(initial.ratingClassical),
      ratingRapid: ratingToInput(initial.ratingRapid),
      ratingBlitz: ratingToInput(initial.ratingBlitz),
      clubs: initial.clubs ?? "",
    },
  });

  useEffect(() => {
    onDirtyChange("chess", isDirty);
  }, [isDirty, onDirtyChange]);

  async function onSubmit(raw: ChessForm) {
    const parsed = chessSchema.safeParse(raw);
    if (!parsed.success) {
      applyZodIssues(parsed.error, CHESS_FIELDS, setError, (code) => t(`validation.${code}`));
      toast({ tone: "error", title: t("saveError") });
      return;
    }

    const result = await submitProfileSection("chess", raw);
    if (result.ok) {
      const saved = result.values as ChessValues;
      reset({
        fideId: saved.fideId ?? "",
        ratingClassical: ratingToInput(saved.ratingClassical),
        ratingRapid: ratingToInput(saved.ratingRapid),
        ratingBlitz: ratingToInput(saved.ratingBlitz),
        clubs: saved.clubs ?? "",
      });
      toast({ tone: "success", title: t("saved") });
      return;
    }
    if (result.status === 401) {
      toast({ tone: "error", title: t("sessionExpired") });
      navigateFullPage(profileLoginUrl(locale));
      return;
    }
    if (result.status === 400 && result.issues) {
      applyApiIssues(result.issues, CHESS_FIELDS, setError, (code) => t(`validation.${code}`));
    }
    toast({ tone: "error", title: result.status === 0 ? t("networkError") : t("saveError") });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Card className="gap-6 py-6 shadow-[0_8px_32px_#10251a08]">
        <CardHeader className="justify-items-start gap-1.5 px-5 text-start sm:px-7">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-xl">{t("chessTitle")}</CardTitle>
            <span className="rounded-full bg-background px-2 py-0.5 text-xs font-normal text-muted-foreground">
              {t("optional")}
            </span>
          </div>
          <CardDescription className="text-sm">{t("chessDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="px-5 sm:px-7">
          <div className="max-w-sm">
            <label htmlFor="profile-fide-id" className="field-label">
              {t("fideId")}
            </label>
            <input
              id="profile-fide-id"
              type="text"
              dir="ltr"
              inputMode="numeric"
              autoComplete="off"
              className="field text-start"
              aria-invalid={errors.fideId ? "true" : undefined}
              aria-describedby={errors.fideId ? "profile-fide-id-error" : undefined}
              {...register("fideId")}
            />
            <FieldError id="profile-fide-id-error" message={errors.fideId?.message} />
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-3">
            <div>
              <label htmlFor="profile-rating-classical" className="field-label">
                {t("ratingClassical")}
              </label>
              <input
                id="profile-rating-classical"
                type="text"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                className="field text-start"
                aria-invalid={errors.ratingClassical ? "true" : undefined}
                aria-describedby={
                  errors.ratingClassical
                    ? "profile-rating-hint profile-rating-classical-error"
                    : "profile-rating-hint"
                }
                {...register("ratingClassical")}
              />
              <FieldError id="profile-rating-classical-error" message={errors.ratingClassical?.message} />
            </div>
            <div>
              <label htmlFor="profile-rating-rapid" className="field-label">
                {t("ratingRapid")}
              </label>
              <input
                id="profile-rating-rapid"
                type="text"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                className="field text-start"
                aria-invalid={errors.ratingRapid ? "true" : undefined}
                aria-describedby={
                  errors.ratingRapid ? "profile-rating-hint profile-rating-rapid-error" : "profile-rating-hint"
                }
                {...register("ratingRapid")}
              />
              <FieldError id="profile-rating-rapid-error" message={errors.ratingRapid?.message} />
            </div>
            <div>
              <label htmlFor="profile-rating-blitz" className="field-label">
                {t("ratingBlitz")}
              </label>
              <input
                id="profile-rating-blitz"
                type="text"
                dir="ltr"
                inputMode="numeric"
                autoComplete="off"
                className="field text-start"
                aria-invalid={errors.ratingBlitz ? "true" : undefined}
                aria-describedby={
                  errors.ratingBlitz ? "profile-rating-hint profile-rating-blitz-error" : "profile-rating-hint"
                }
                {...register("ratingBlitz")}
              />
              <FieldError id="profile-rating-blitz-error" message={errors.ratingBlitz?.message} />
            </div>
          </div>
          <p id="profile-rating-hint" className="mt-1.5 text-sm text-muted-foreground">
            {t("ratingHint")}
          </p>

          <div className="mt-5">
            <label htmlFor="profile-clubs" className="field-label">
              {t("clubs")}
            </label>
            <textarea
              id="profile-clubs"
              rows={3}
              className="field min-h-24 resize-y"
              aria-invalid={errors.clubs ? "true" : undefined}
              aria-describedby={errors.clubs ? "profile-clubs-hint profile-clubs-error" : "profile-clubs-hint"}
              {...register("clubs")}
            />
            <p id="profile-clubs-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("clubsHint")}
            </p>
            <FieldError id="profile-clubs-error" message={errors.clubs?.message} />
          </div>

          <div className="mt-6 flex justify-end border-t pt-5">
            <button
              type="submit"
              className="action min-w-28"
              disabled={isSubmitting || !isDirty}
              aria-label={t("saveAria", { section: t("chessTitle") })}
            >
              {isSubmitting ? t("saving") : t("save")}
            </button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
