import { describe, expect, it } from "vitest";
import { lowestDefaultFee, sortFeeRules } from "./fees";

describe("fee helpers", () => {
  it("takes the lowest default fee among sections and ignores conditional discounts", () => {
    const fee = lowestDefaultFee([
      {
        feeRules: [
          { amountToman: 700_000, isDefault: false },
          { amountToman: 1_200_000, isDefault: true },
        ],
      },
      {
        feeRules: [
          { amountToman: 500_000, isDefault: false },
          { amountToman: 800_000, isDefault: true },
        ],
      },
    ]);
    expect(fee).toBe(800_000);
  });

  it("returns null when no default rule exists", () => {
    expect(lowestDefaultFee([{ feeRules: [{ amountToman: 500_000, isDefault: false }] }])).toBeNull();
    expect(lowestDefaultFee([])).toBeNull();
  });

  it("orders fee rules by priority", () => {
    const rules = [
      { label: "default", priority: 2, isDefault: true },
      { label: "host", priority: 1, isDefault: false },
    ];
    expect(sortFeeRules(rules).map((rule) => rule.label)).toEqual(["host", "default"]);
    expect(sortFeeRules(rules).map((rule) => rule.priority)).toEqual([1, 2]);
  });
});
