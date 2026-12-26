"use client";

import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { DatePickerField } from "@/components/date-picker";
import { useToast } from "@/components/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { calculateAge } from "@/lib/age";
import type { Calendar } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import { navigateFullPage } from "@/lib/navigation";
import { formatNumber } from "@/lib/numbers";
import { cn } from "@/lib/utils";
import { maskNationalId, normalizeNationalId } from "@/modules/profiles/national-id";
import { identitySchema, type GenderValue, type ProfileSection } from "@/modules/profiles/schemas";
import type { IdentitySaveResult, OwnerProfile } from "@/modules/profiles/service";
import { FieldError } from "./field-error";
import { applyApiIssues, applyZodIssues } from "./form-errors";
import { profileLoginUrl, submitProfileSection } from "./profile-api";

type IdentityForm = {
  firstName: string;
  lastName: string;
  birthDate: string;
  gender: GenderValue | "";
  nationalId: string;
  federationCode: string;
};

const IDENTITY_FIELDS = ["firstName", "lastName", "birthDate", "gender", "nationalId", "federationCode"] as const;

type IdentitySectionProps = {
  initial: Pick<
    OwnerProfile,
    "firstName" | "lastName" | "birthDate" | "gender" | "nationalId" | "federationCode"
  >;
  calendar: Calendar;
  today: string;
  locale: Locale;
  onDirtyChange: (section: ProfileSection, dirty: boolean) => void;
};

export function IdentitySection({ initial, calendar, today, locale, onDirtyChange }: IdentitySectionProps) {
  const t = useTranslations("profile");
  const common = useTranslations("common");
  const { toast } = useToast();
  const [revealed, setRevealed] = useState(initial.nationalId === null);
  const nationalIdRef = useRef<HTMLInputElement>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<IdentityForm>({
    defaultValues: {
      firstName: initial.firstName ?? "",
      lastName: initial.lastName ?? "",
      birthDate: initial.birthDate ?? "",
      gender: initial.gender ?? "",
      nationalId: initial.nationalId ?? "",
      federationCode: initial.federationCode ?? "",
    },
  });

  const genderValue = useWatch({ control, name: "gender" });
  const birthDateValue = useWatch({ control, name: "birthDate" });
  const nationalIdValue = useWatch({ control, name: "nationalId" });
  const age = calculateAge(birthDateValue, today);

  useEffect(() => {
    onDirtyChange("identity", isDirty);
  }, [isDirty, onDirtyChange]);

  async function onSubmit(raw: IdentityForm) {
    const parsed = identitySchema.safeParse(raw);
    if (!parsed.success) {
      applyZodIssues(parsed.error, IDENTITY_FIELDS, setError, (code) => t(`validation.${code}`));
      toast({ tone: "error", title: t("saveError") });
      return;
    }

    const result = await submitProfileSection("identity", raw);
    if (result.ok) {
      const saved = result.values as IdentitySaveResult;
      reset({
        firstName: saved.firstName ?? "",
        lastName: saved.lastName ?? "",
        birthDate: saved.birthDate ?? "",
        gender: saved.gender ?? "",
        nationalId: saved.hasNationalId ? normalizeNationalId(raw.nationalId) : "",
        federationCode: saved.federationCode ?? "",
      });
      setRevealed(!saved.hasNationalId);
      toast({ tone: "success", title: t("saved") });
      return;
    }
    if (result.status === 401) {
      toast({ tone: "error", title: t("sessionExpired") });
      navigateFullPage(profileLoginUrl(locale));
      return;
    }
    if (result.status === 400 && result.issues) {
      applyApiIssues(result.issues, IDENTITY_FIELDS, setError, (code) => t(`validation.${code}`));
    }
    toast({ tone: "error", title: result.status === 0 ? t("networkError") : t("saveError") });
  }

  const saveDisabled = isSubmitting || !isDirty;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Card className="gap-6 py-6 shadow-[0_8px_32px_#10251a08]">
        <CardHeader className="justify-items-start gap-1.5 px-5 text-start sm:px-7">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-xl">{t("identityTitle")}</CardTitle>
            <span className="rounded-full bg-background px-2 py-0.5 text-xs font-normal text-muted-foreground">
              {t("optional")}
            </span>
          </div>
          <CardDescription className="text-sm">{t("identityDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="px-5 sm:px-7">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-first-name" className="field-label">
                {t("firstName")}
              </label>
              <input
                id="profile-first-name"
                type="text"
                autoComplete="given-name"
                className="field"
                aria-invalid={errors.firstName ? "true" : undefined}
                aria-describedby={errors.firstName ? "profile-first-name-error" : undefined}
                {...register("firstName")}
              />
              <FieldError id="profile-first-name-error" message={errors.firstName?.message} />
            </div>
            <div>
              <label htmlFor="profile-last-name" className="field-label">
                {t("lastName")}
              </label>
              <input
                id="profile-last-name"
                type="text"
                autoComplete="family-name"
                className="field"
                aria-invalid={errors.lastName ? "true" : undefined}
                aria-describedby={errors.lastName ? "profile-last-name-error" : undefined}
                {...register("lastName")}
              />
              <FieldError id="profile-last-name-error" message={errors.lastName?.message} />
            </div>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-birth-date" className="field-label">
                {t("birthDate")}
              </label>
              <Controller
                name="birthDate"
                control={control}
                render={({ field }) => (
                  <DatePickerField
                    id="profile-birth-date"
                    value={field.value}
                    onChange={field.onChange}
                    calendar={calendar}
                    locale={locale}
                    today={today}
                    placeholder={t("birthDatePlaceholder")}
                    invalid={Boolean(errors.birthDate)}
                    describedBy={
                      errors.birthDate ? "profile-birth-date-error" : age !== null ? "profile-birth-age" : undefined
                    }
                  />
                )}
              />
              <FieldError id="profile-birth-date-error" message={errors.birthDate?.message} />
              {age !== null && (
                <p id="profile-birth-age" className="mt-1.5 text-sm text-muted-foreground">
                  {t("age", { age: formatNumber(age, locale) })}
                </p>
              )}
            </div>

            <fieldset>
              <legend className="field-label">{t("gender")}</legend>
              <div className="flex flex-wrap items-center gap-3">
                {(["MALE", "FEMALE"] as const).map((gender) => (
                  <label
                    key={gender}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border bg-card px-4 text-sm has-[:checked]:border-primary has-[:checked]:bg-soft has-[:checked]:font-bold"
                  >
                    <input
                      type="radio"
                      value={gender}
                      className="size-4 accent-[var(--primary)]"
                      {...register("gender")}
                    />
                    {gender === "MALE" ? t("genderMale") : t("genderFemale")}
                  </label>
                ))}
              </div>
              {genderValue !== "" && (
                <button
                  type="button"
                  onClick={() => setValue("gender", "", { shouldDirty: true })}
                  className="mt-1 inline-flex min-h-11 items-center text-sm text-primary hover:underline"
                >
                  {common("clear")}
                </button>
              )}
              <FieldError id="profile-gender-error" message={errors.gender?.message} />
            </fieldset>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-national-id" className="field-label">
                {t("nationalId")}
              </label>
              <div className="flex items-start gap-2">
                <Controller
                  name="nationalId"
                  control={control}
                  render={({ field }) => {
                    const showMasked = !revealed && field.value.length > 0;
                    return (
                      <input
                        id="profile-national-id"
                        ref={(element) => {
                          nationalIdRef.current = element;
                          field.ref(element);
                        }}
                        name={field.name}
                        onBlur={field.onBlur}
                        type="text"
                        dir="ltr"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder={t("nationalIdPlaceholder")}
                        value={showMasked ? maskNationalId(field.value) : field.value}
                        readOnly={showMasked}
                        onClick={() => {
                          if (showMasked) setRevealed(true);
                        }}
                        onChange={(event) => field.onChange(event.target.value)}
                        aria-invalid={errors.nationalId ? "true" : undefined}
                        aria-describedby={
                          errors.nationalId
                            ? "profile-national-id-hint profile-national-id-error"
                            : "profile-national-id-hint"
                        }
                        className={cn("field min-w-0 flex-1 text-start", showMasked && "cursor-pointer")}
                      />
                    );
                  }}
                />
                {nationalIdValue.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={revealed}
                    aria-controls="profile-national-id"
                    onClick={() => {
                      setRevealed((value) => !value);
                      nationalIdRef.current?.focus();
                    }}
                    className="action-outline shrink-0 gap-1.5 px-3"
                  >
                    {revealed ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                    {revealed ? t("nationalIdHide") : t("nationalIdShow")}
                  </button>
                )}
              </div>
              <p id="profile-national-id-hint" className="mt-1.5 text-sm text-muted-foreground">
                {t("nationalIdHint")}
              </p>
              <FieldError id="profile-national-id-error" message={errors.nationalId?.message} />
            </div>

            <div>
              <label htmlFor="profile-federation-code" className="field-label">
                {t("federationCode")}
              </label>
              <input
                id="profile-federation-code"
                type="text"
                dir="ltr"
                autoComplete="off"
                className="field text-start"
                aria-invalid={errors.federationCode ? "true" : undefined}
                aria-describedby={
                  errors.federationCode ? "profile-federation-hint profile-federation-error" : "profile-federation-hint"
                }
                {...register("federationCode")}
              />
              <p id="profile-federation-hint" className="mt-1.5 text-sm text-muted-foreground">
                {t("federationCodeHint")}
              </p>
              <FieldError id="profile-federation-error" message={errors.federationCode?.message} />
            </div>
          </div>

          <div className="mt-6 flex justify-end border-t pt-5">
            <button
              type="submit"
              className="action min-w-28"
              disabled={saveDisabled}
              aria-label={t("saveAria", { section: t("identityTitle") })}
            >
              {isSubmitting ? t("saving") : t("save")}
            </button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
