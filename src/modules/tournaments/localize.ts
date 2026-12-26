import type { Locale } from "@/lib/i18n/routing";

/** Picks the English text when the locale is English and a translation exists; otherwise Persian. */
export function localizedText(locale: Locale, fa: string, en?: string | null): string {
  if (locale === "en" && en && en.trim().length > 0) return en.trim();
  return fa;
}

export function hasLatinText(en?: string | null): boolean {
  return Boolean(en && en.trim().length > 0);
}

/** Localized optional text: prefers the active language and falls back to the other one. */
export function localizedTextOrNull(locale: Locale, fa: string | null, en: string | null): string | null {
  const source = locale === "en" ? (hasLatinText(en) ? en : fa) : (fa && fa.trim().length > 0 ? fa : en);
  if (!source || source.trim().length === 0) return null;
  return source.trim();
}
