import type { Locale } from "./i18n/routing";

export const intlLocale = { fa: "fa-IR", en: "en-US" } as const;

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale[locale]).format(value);
}

// Convert Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII digits.
export function normalizeDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String.fromCharCode(0x30 + code - (code >= 0x6f0 ? 0x6f0 : 0x660));
  });
}

// Keep leading zeros and separators in identifiers and other preformatted values.
export function localizeDigits(value: string, locale: Locale): string {
  const digits = new Intl.NumberFormat(intlLocale[locale]);
  return value.replace(/[0-9۰-۹٠-٩]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const zero = code >= 0x6f0 ? 0x6f0 : code >= 0x660 ? 0x660 : 0x30;
    return digits.format(code - zero);
  });
}
