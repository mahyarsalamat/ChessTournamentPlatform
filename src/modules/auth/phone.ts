import { normalizeDigits } from "@/lib/numbers";

export const IRAN_MOBILE_PATTERN = /^09\d{9}$/;

/**
 * Normalizes Iranian mobile numbers (Persian/Arabic digits, spaces, dashes,
 * +98 / 0098 / 98 / bare 9xxxxxxxxx prefixes) to `09xxxxxxxxx`.
 * Returns null when the value is not a valid Iranian mobile number.
 */
export function normalizeIranianMobile(value: string): string | null {
  let digits = normalizeDigits(value).replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("0098")) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith("98") && digits.length === 12) digits = `0${digits.slice(2)}`;
  else if (digits.startsWith("9") && digits.length === 10) digits = `0${digits}`;
  return IRAN_MOBILE_PATTERN.test(digits) ? digits : null;
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}
