import { z } from "zod";
import type { Locale } from "./i18n/routing";
import { intlLocale } from "./numbers";

export const TIME_ZONE = "Asia/Tehran";
const calendarSchema = z.enum(["jalali", "gregorian"]);
export type Calendar = z.infer<typeof calendarSchema>;

export function resolveCalendar(locale: Locale, cookie?: string): Calendar {
  const result = calendarSchema.safeParse(cookie);
  return result.success ? result.data : locale === "fa" ? "jalali" : "gregorian";
}

function formatter(locale: Locale, calendar: Calendar, withTime: boolean) {
  return new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: TIME_ZONE,
    calendar: calendar === "jalali" ? "persian" : "gregory",
    dateStyle: "long",
    timeStyle: withTime ? "short" : undefined,
  });
}

export function formatDate(date: Date, locale: Locale, calendar = resolveCalendar(locale)): string {
  return formatter(locale, calendar, false).format(date);
}

export function formatDateTime(date: Date, locale: Locale, calendar = resolveCalendar(locale)): string {
  return formatter(locale, calendar, true).format(date);
}

// Compare local days, including midnight transitions and historical offset changes.
const tehranDay = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE, year: "numeric", month: "numeric", day: "numeric",
});

function dayNumber(date: Date): number {
  const parts = Object.fromEntries(tehranDay.formatToParts(date).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day) / 86_400_000;
}

export function formatRelative(
  date: Date,
  locale: Locale,
  calendar = resolveCalendar(locale),
  now = new Date(),
): string {
  const days = dayNumber(date) - dayNumber(now);
  if (Math.abs(days) >= 7) return formatDate(date, locale, calendar);
  const relative = new Intl.RelativeTimeFormat(intlLocale[locale], { numeric: "auto" });
  if (days !== 0) return relative.format(days, "day");

  const seconds = Math.trunc((date.getTime() - now.getTime()) / 1000);
  if (Math.abs(seconds) < 60) return relative.format(seconds, "second");
  if (Math.abs(seconds) < 3600) return relative.format(Math.trunc(seconds / 60), "minute");
  return relative.format(Math.trunc(seconds / 3600), "hour");
}
