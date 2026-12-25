import en from "../messages/en/common.json";
import fa from "../messages/fa/common.json";
import type { Locale } from "./i18n/routing";
import { formatNumber } from "./numbers";

const labels = { fa, en };

function integer(amount: number): number {
  if (!Number.isSafeInteger(amount)) throw new RangeError("Expected a safe integer amount");
  return amount;
}

export function tomanToRial(amount: number): number {
  return integer(integer(amount) * 10);
}

export function rialToToman(amount: number): number {
  if (integer(amount) % 10 !== 0) throw new RangeError("Expected a whole Toman amount");
  return amount / 10;
}

export function formatToman(amount: number, locale: Locale): string {
  return `${formatNumber(integer(amount), locale)} ${labels[locale].toman}`;
}

export function formatRial(amount: number, locale: Locale): string {
  return `${formatNumber(integer(amount), locale)} ${labels[locale].rial}`;
}
