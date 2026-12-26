"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useToast } from "@/components/toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Locale } from "@/lib/i18n/routing";
import { navigateFullPage } from "@/lib/navigation";
import { locationSchema, type LocationValues, type ProfileSection } from "@/modules/profiles/schemas";
import type { ProvinceOption } from "@/modules/profiles/queries";
import type { OwnerProfile } from "@/modules/profiles/service";
import { FieldError } from "./field-error";
import { applyApiIssues, applyZodIssues } from "./form-errors";
import { profileLoginUrl, submitProfileSection } from "./profile-api";

type LocationForm = { provinceId: string; cityId: string };
const LOCATION_FIELDS = ["provinceId", "cityId"] as const;

type LocationSectionProps = {
  initial: Pick<OwnerProfile, "provinceId" | "cityId">;
  provinces: ProvinceOption[];
  locale: Locale;
  onDirtyChange: (section: ProfileSection, dirty: boolean) => void;
};

export function LocationSection({ initial, provinces, locale, onDirtyChange }: LocationSectionProps) {
  const t = useTranslations("profile");
  const { toast } = useToast();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<LocationForm>({
    defaultValues: {
      provinceId: initial.provinceId ?? "",
      cityId: initial.cityId ?? "",
    },
  });

  const provinceValue = useWatch({ control, name: "provinceId" });
  const selectedProvince = provinces.find((province) => province.id === provinceValue);
  const cities = selectedProvince?.cities ?? [];

  useEffect(() => {
    onDirtyChange("location", isDirty);
  }, [isDirty, onDirtyChange]);

  function labelFor(option: { nameFa: string; nameEn: string }): string {
    return locale === "fa" ? option.nameFa : option.nameEn;
  }

  async function onSubmit(raw: LocationForm) {
    const parsed = locationSchema.safeParse(raw);
    if (!parsed.success) {
      applyZodIssues(parsed.error, LOCATION_FIELDS, setError, (code) => t(`validation.${code}`));
      toast({ tone: "error", title: t("saveError") });
      return;
    }

    const result = await submitProfileSection("location", raw);
    if (result.ok) {
      const saved = result.values as LocationValues;
      reset({
        provinceId: saved.provinceId ?? "",
        cityId: saved.cityId ?? "",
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
      applyApiIssues(result.issues, LOCATION_FIELDS, setError, (code) => t(`validation.${code}`));
    }
    toast({ tone: "error", title: result.status === 0 ? t("networkError") : t("saveError") });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Card className="gap-6 py-6 shadow-[0_8px_32px_#10251a08]">
        <CardHeader className="justify-items-start gap-1.5 px-5 text-start sm:px-7">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-xl">{t("locationTitle")}</CardTitle>
            <span className="rounded-full bg-background px-2 py-0.5 text-xs font-normal text-muted-foreground">
              {t("optional")}
            </span>
          </div>
          <CardDescription className="text-sm">{t("locationDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="px-5 sm:px-7">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-province" className="field-label">
                {t("province")}
              </label>
              <select
                id="profile-province"
                className="field"
                aria-invalid={errors.provinceId ? "true" : undefined}
                aria-describedby={errors.provinceId ? "profile-province-error" : undefined}
                {...register("provinceId", {
                  onChange: () => {
                    setValue("cityId", "", { shouldDirty: true });
                  },
                })}
              >
                <option value="">{t("chooseProvince")}</option>
                {provinces.map((province) => (
                  <option key={province.id} value={province.id}>
                    {labelFor(province)}
                  </option>
                ))}
              </select>
              <FieldError id="profile-province-error" message={errors.provinceId?.message} />
            </div>

            <div>
              <label htmlFor="profile-city" className="field-label">
                {t("city")}
              </label>
              <select
                id="profile-city"
                className="field"
                disabled={!selectedProvince}
                aria-invalid={errors.cityId ? "true" : undefined}
                aria-describedby={
                  errors.cityId
                    ? "profile-city-hint profile-city-error"
                    : !selectedProvince
                      ? "profile-city-hint"
                      : undefined
                }
                {...register("cityId")}
              >
                <option value="">{t("chooseCity")}</option>
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {labelFor(city)}
                  </option>
                ))}
              </select>
              {!selectedProvince && (
                <p id="profile-city-hint" className="mt-1.5 text-sm text-muted-foreground">
                  {t("cityNeedsProvince")}
                </p>
              )}
              <FieldError id="profile-city-error" message={errors.cityId?.message} />
            </div>
          </div>

          <div className="mt-6 flex justify-end border-t pt-5">
            <button
              type="submit"
              className="action min-w-28"
              disabled={isSubmitting || !isDirty}
              aria-label={t("saveAria", { section: t("locationTitle") })}
            >
              {isSubmitting ? t("saving") : t("save")}
            </button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
