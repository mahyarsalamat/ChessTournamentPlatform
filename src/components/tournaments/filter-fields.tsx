"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Calendar } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import type { ProvinceOption } from "@/modules/profiles/queries";
import type { FilterFormValues } from "@/modules/tournaments/form";
import {
  AUDIENCE_VALUES,
  MODE_VALUES,
  TIME_CONTROL_VALUES,
  type TimeControlValue,
} from "@/modules/tournaments/schemas";
import { DatePickerField } from "@/components/date-picker";

type FilterFieldsProps = {
  idPrefix: string;
  value: FilterFormValues;
  onChange: (next: FilterFormValues) => void;
  provinces: readonly ProvinceOption[];
  calendar: Calendar;
  locale: Locale;
  today: string;
  /** Calendar popup rendered in a portal so it can float above the mobile sheet. */
  portalDates?: boolean;
};

function placeName(locale: Locale, nameFa: string, nameEn: string): string {
  return locale === "en" && nameEn.trim() ? nameEn : nameFa;
}

export function FilterFields({
  idPrefix,
  value,
  onChange,
  provinces,
  calendar,
  locale,
  today,
  portalDates = false,
}: FilterFieldsProps) {
  const t = useTranslations("tournaments");

  const inferredProvince = value.provinceId
    ? provinces.find((province) => province.id === value.provinceId)
    : provinces.find((province) => province.cities.some((city) => city.id === value.cityId));
  const activeProvinceId = inferredProvince?.id ?? "";
  const cities = inferredProvince?.cities ?? [];

  function toggleTimeControl(timeControl: TimeControlValue, checked: boolean) {
    const selected = new Set(value.timeControls);
    if (checked) selected.add(timeControl);
    else selected.delete(timeControl);
    onChange({
      ...value,
      timeControls: TIME_CONTROL_VALUES.filter((entry) => selected.has(entry)),
    });
  }

  function changeFrom(from: string) {
    const clearTo = from !== "" && value.to !== "" && from > value.to;
    onChange({ ...value, from, to: clearTo ? "" : value.to });
  }

  function changeTo(to: string) {
    const clearFrom = to !== "" && value.from !== "" && to < value.from;
    onChange({ ...value, from: clearFrom ? "" : value.from, to });
  }

  const audienceLabels: Record<(typeof AUDIENCE_VALUES)[number], string> = {
    open: t("filters.audienceOpen"),
    women: t("filters.audienceWomen"),
    seniors: t("filters.audienceSeniors"),
    age_group: t("filters.audienceAgeGroup"),
  };

  const ratingHintId = `${idPrefix}-rating-hint`;

  return (
    <div className="min-w-0 space-y-4">
      <div>
        <label htmlFor={`${idPrefix}-q`} className="field-label">
          {t("filters.search")}
        </label>
        <div className="relative">
          <Search
            size={17}
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            id={`${idPrefix}-q`}
            type="search"
            autoComplete="off"
            maxLength={100}
            value={value.q}
            onChange={(event) => onChange({ ...value, q: event.target.value })}
            placeholder={t("filters.searchPlaceholder")}
            className="field min-w-0 ps-10"
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-mode`} className="field-label">
          {t("filters.mode")}
        </label>
        <select
          id={`${idPrefix}-mode`}
          className="field"
          value={value.mode}
          onChange={(event) =>
            onChange({ ...value, mode: event.target.value as FilterFormValues["mode"] })
          }
        >
          <option value="">{t("filters.modeAll")}</option>
          {MODE_VALUES.map((mode) => (
            <option key={mode} value={mode}>
              {t(`mode.${mode}`)}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="min-w-0">
        <legend className="field-label">{t("filters.timeControl")}</legend>
        <div className="flex flex-wrap gap-2">
          {TIME_CONTROL_VALUES.map((timeControl) => {
            const checked = value.timeControls.includes(timeControl);
            return (
              <label
                key={timeControl}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border bg-card px-3 text-sm hover:bg-soft"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={checked}
                  onChange={(event) => toggleTimeControl(timeControl, event.target.checked)}
                />
                <span>{t(`timeControl.${timeControl}`)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor={`${idPrefix}-province`} className="field-label">
          {t("filters.province")}
        </label>
        <select
          id={`${idPrefix}-province`}
          className="field"
          value={activeProvinceId}
          onChange={(event) => onChange({ ...value, provinceId: event.target.value, cityId: "" })}
        >
          <option value="">{t("filters.provinceAll")}</option>
          {provinces.map((province) => (
            <option key={province.id} value={province.id}>
              {placeName(locale, province.nameFa, province.nameEn)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-city`} className="field-label">
          {t("filters.city")}
        </label>
        <select
          id={`${idPrefix}-city`}
          className="field"
          value={value.cityId}
          disabled={cities.length === 0}
          onChange={(event) =>
            onChange({
              ...value,
              provinceId: value.provinceId || activeProvinceId,
              cityId: event.target.value,
            })
          }
        >
          <option value="">{t(cities.length === 0 ? "filters.cityChooseProvince" : "filters.cityAll")}</option>
          {cities.map((city) => (
            <option key={city.id} value={city.id}>
              {placeName(locale, city.nameFa, city.nameEn)}
            </option>
          ))}
        </select>
      </div>

      <div className="min-w-0">
        <span className="field-label">{t("filters.dateRange")}</span>
        <div className="space-y-2">
          <div>
            <label htmlFor={`${idPrefix}-from`} className="mb-1 block text-xs text-muted-foreground">
              {t("filters.from")}
            </label>
            <DatePickerField
              id={`${idPrefix}-from`}
              value={value.from}
              onChange={changeFrom}
              calendar={calendar}
              locale={locale}
              today={today}
              minIso="1900-01-01"
              maxIso="2100-12-31"
              portal={portalDates}
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-to`} className="mb-1 block text-xs text-muted-foreground">
              {t("filters.to")}
            </label>
            <DatePickerField
              id={`${idPrefix}-to`}
              value={value.to}
              onChange={changeTo}
              calendar={calendar}
              locale={locale}
              today={today}
              minIso="1900-01-01"
              maxIso="2100-12-31"
              portal={portalDates}
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-audience`} className="field-label">
          {t("filters.audience")}
        </label>
        <select
          id={`${idPrefix}-audience`}
          className="field"
          value={value.audience}
          onChange={(event) =>
            onChange({ ...value, audience: event.target.value as FilterFormValues["audience"] })
          }
        >
          <option value="">{t("filters.audienceAll")}</option>
          {AUDIENCE_VALUES.map((audience) => (
            <option key={audience} value={audience}>
              {audienceLabels[audience]}
            </option>
          ))}
        </select>
      </div>

      <div className="min-w-0">
        <span className="field-label">{t("filters.rating")}</span>
        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0">
            <label htmlFor={`${idPrefix}-rating-min`} className="mb-1 block text-xs text-muted-foreground">
              {t("filters.ratingMin")}
            </label>
            <input
              id={`${idPrefix}-rating-min`}
              type="text"
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              maxLength={6}
              value={value.ratingMin}
              aria-describedby={ratingHintId}
              onChange={(event) => onChange({ ...value, ratingMin: event.target.value })}
              className="field min-w-0 text-start"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${idPrefix}-rating-max`} className="mb-1 block text-xs text-muted-foreground">
              {t("filters.ratingMax")}
            </label>
            <input
              id={`${idPrefix}-rating-max`}
              type="text"
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              maxLength={6}
              value={value.ratingMax}
              aria-describedby={ratingHintId}
              onChange={(event) => onChange({ ...value, ratingMax: event.target.value })}
              className="field min-w-0 text-start"
            />
          </div>
        </div>
        <p id={ratingHintId} className="mt-1.5 text-xs text-muted-foreground">
          {t("filters.ratingHint")}
        </p>
      </div>

      <div className="space-y-1">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={value.onlyWithFreeSeats}
            onChange={(event) => onChange({ ...value, onlyWithFreeSeats: event.target.checked })}
          />
          <span>{t("filters.freeSeats")}</span>
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={value.includePast}
            onChange={(event) => onChange({ ...value, includePast: event.target.checked })}
          />
          <span>{t("filters.includePast")}</span>
        </label>
      </div>
    </div>
  );
}
