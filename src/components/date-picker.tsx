"use client";

import { CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";
import DateObject from "react-date-object";
import gregorian from "react-date-object/calendars/gregorian";
import persian from "react-date-object/calendars/persian";
import gregorian_en from "react-date-object/locales/gregorian_en";
import gregorian_fa from "react-date-object/locales/gregorian_fa";
import persian_en from "react-date-object/locales/persian_en";
import persian_fa from "react-date-object/locales/persian_fa";
import DatePicker from "react-multi-date-picker";
import type { Calendar } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";

type DatePickerFieldProps = {
  id: string;
  value: string;
  onChange: (isoDate: string) => void;
  calendar: Calendar;
  locale: Locale;
  today: string;
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  /** Earliest selectable ISO date; defaults to 1900-01-01. */
  minIso?: string;
  /** Latest selectable ISO date; defaults to `today`. */
  maxIso?: string;
  /** Render the popup calendar in a portal (used inside bottom sheets). */
  portal?: boolean;
};

function pad(value: number, length: number): string {
  return String(value).padStart(length, "0");
}

function parseIso(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function calendarsFor(calendar: Calendar, locale: Locale) {
  if (calendar === "jalali") {
    return { cal: persian, loc: locale === "fa" ? persian_fa : persian_en };
  }
  return { cal: gregorian, loc: locale === "fa" ? gregorian_fa : gregorian_en };
}

function toDisplayDate(iso: string, cal: typeof persian | typeof gregorian, loc: typeof persian_fa): DateObject | "" {
  const parts = parseIso(iso);
  if (!parts) return "";
  const base = new DateObject({ ...parts, calendar: gregorian, locale: gregorian_en });
  return base.convert(cal, loc);
}

function toIsoDate(date: DateObject): string {
  const gregorianDate = date.convert(gregorian, gregorian_en);
  return `${pad(gregorianDate.year, 4)}-${pad(gregorianDate.month.number, 2)}-${pad(gregorianDate.day, 2)}`;
}

/**
 * The single calendar-aware date field used across the app.
 * Stores ISO `YYYY-MM-DD` Gregorian dates and displays Jalali or Gregorian
 * according to the calendar preference and language.
 */
export function DatePickerField({
  id,
  value,
  onChange,
  calendar,
  locale,
  today,
  placeholder,
  invalid = false,
  describedBy,
  minIso = "1900-01-01",
  maxIso,
  portal = false,
}: DatePickerFieldProps) {
  const t = useTranslations("common");
  const { cal, loc } = calendarsFor(calendar, locale);
  const displayValue = toDisplayDate(value, cal, loc);
  const maxParts = parseIso(maxIso ?? today);
  const maxDate = maxParts
    ? new DateObject({ ...maxParts, calendar: gregorian, locale: gregorian_en }).convert(cal, loc)
    : undefined;
  const minParts = parseIso(minIso);
  const minDate = minParts
    ? new DateObject({ ...minParts, calendar: gregorian, locale: gregorian_en }).convert(cal, loc)
    : new DateObject({ year: 1900, month: 1, day: 1, calendar: gregorian, locale: gregorian_en }).convert(cal, loc);

  return (
    <div>
      <DatePicker
        calendar={cal}
        locale={loc}
        format="YYYY/MM/DD"
        value={displayValue}
        onChange={(date) => {
          const selected = Array.isArray(date) ? date[0] : date;
          onChange(selected ? toIsoDate(selected) : "");
        }}
        minDate={minDate}
        maxDate={maxDate}
        calendarPosition="bottom-start"
        portal={portal}
        zIndex={60}
        className="chess-datepicker"
        containerClassName="w-full"
        render={(display, openCalendar) => (
          <div className="relative">
            <input
              id={id}
              type="text"
              readOnly
              dir="ltr"
              autoComplete="off"
              value={display}
              placeholder={placeholder}
              onClick={openCalendar}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
                  event.preventDefault();
                  openCalendar();
                }
              }}
              aria-invalid={invalid ? "true" : undefined}
              aria-describedby={describedBy}
              className={cn("field cursor-pointer pe-10 text-start")}
            />
            <CalendarDays
              size={18}
              className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          </div>
        )}
      />
      {displayValue && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="mt-1 inline-flex min-h-11 items-center text-sm text-primary hover:underline"
        >
          {t("clear")}
        </button>
      )}
    </div>
  );
}
