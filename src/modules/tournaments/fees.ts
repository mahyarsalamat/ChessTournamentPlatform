export type FeeRuleLike = {
  amountToman: number;
  isDefault: boolean;
};

export type FeeSectionLike = {
  feeRules: readonly FeeRuleLike[];
};

/**
 * "From X Toman" on tournament cards: the lowest default fee among all
 * sections. Conditional rules (host-city, gender, age) never lower the
 * advertised starting price because they only apply to some players.
 */
export function lowestDefaultFee(sections: readonly FeeSectionLike[]): number | null {
  let lowest: number | null = null;
  for (const section of sections) {
    for (const rule of section.feeRules) {
      if (!rule.isDefault) continue;
      const amount = Number.isFinite(rule.amountToman) ? Math.max(0, Math.trunc(rule.amountToman)) : 0;
      if (lowest === null || amount < lowest) lowest = amount;
    }
  }
  return lowest;
}

/** Fee rules apply in ascending priority order; priority is unique per section. */
export function sortFeeRules<T extends { priority: number; isDefault: boolean }>(rules: readonly T[]): T[] {
  return [...rules].sort((left, right) => {
    if (left.priority !== right.priority) return left.priority - right.priority;
    return Number(right.isDefault) - Number(left.isDefault);
  });
}
