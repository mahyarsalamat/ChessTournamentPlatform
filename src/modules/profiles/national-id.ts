import { normalizeDigits } from "@/lib/numbers";

/** Normalizes Persian/Arabic digits and strips spaces and dashes. */
export function normalizeNationalId(value: string): string {
  return normalizeDigits(value).replace(/[\s-]/g, "");
}

/**
 * Iranian 10-digit national ID checksum.
 * Rejects wrong lengths, repeated identical digits, and failed check digits.
 */
export function isValidIranianNationalId(value: string): boolean {
  const id = normalizeNationalId(value);
  if (!/^\d{10}$/.test(id)) return false;
  if (/^(\d)\1{9}$/.test(id)) return false;

  let sum = 0;
  for (let index = 0; index < 9; index += 1) {
    sum += Number(id[index]) * (10 - index);
  }
  const remainder = sum % 11;
  const checkDigit = Number(id[9]);
  return remainder < 2 ? checkDigit === remainder : checkDigit === 11 - remainder;
}

/** Shows the first three and last two digits, e.g. 123*****45. */
export function maskNationalId(value: string): string {
  const id = normalizeNationalId(value);
  if (id.length < 5) return "*****";
  return `${id.slice(0, 3)}*****${id.slice(-2)}`;
}
