import { normalizeDigits } from "../../lib/numbers";

export const TOPUP_MIN = 10_000;
export const TOPUP_MAX = 50_000_000;

export function validTopup(amount: number) {
  return Number.isSafeInteger(amount) && amount >= TOPUP_MIN && amount <= TOPUP_MAX;
}

export function parseTopup(input: string) {
  const digits = normalizeDigits(input.trim());
  const amount = Number(digits);
  return /^\d+$/.test(digits) && validTopup(amount) ? amount : null;
}

/** Commission on the entry fee only: floor of gross * percent / 100, integer Toman. */
export function computeCommission(grossToman: number, percent: number): number {
  const gross = Number.isSafeInteger(grossToman) && grossToman >= 0 ? grossToman : 0;
  const clamped = Math.min(100, Math.max(0, Math.trunc(percent)));
  return Math.floor((gross * clamped) / 100);
}

export type LedgerSplit = { grossToman: number; commissionPercent: number; commissionToman: number; organizerShareToman: number };

export function splitEntryFee(entryFeeToman: number, percent: number): LedgerSplit {
  const grossToman = Number.isSafeInteger(entryFeeToman) && entryFeeToman >= 0 ? entryFeeToman : 0;
  const commissionPercent = Math.min(100, Math.max(0, Math.trunc(percent)));
  const commissionToman = computeCommission(grossToman, commissionPercent);
  return { grossToman, commissionPercent, commissionToman, organizerShareToman: grossToman - commissionToman };
}

/** Effective commission percent for a tournament: override wins over the organizer default. */
export function effectiveCommissionPercent(override: number | null | undefined, organizerDefault: number): number {
  const percent = override ?? organizerDefault;
  return Math.min(100, Math.max(0, Math.trunc(percent)));
}

export function applyWalletAmount(balanceToman: number, amountToman: number): number {
  return balanceToman + amountToman;
}

export function canApplyAdjustment(balanceToman: number, amountToman: number): boolean {
  return Number.isSafeInteger(amountToman) && amountToman !== 0 && balanceToman + amountToman >= 0;
}
