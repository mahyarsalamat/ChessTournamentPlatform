import { expect, it } from "vitest";
import { formatNumber, localizeDigits } from "./numbers";

it("uses locale-specific decimal and grouping separators", () => {
  expect(formatNumber(1234.5, "fa")).toBe("۱٬۲۳۴٫۵");
  expect(formatNumber(1234.5, "en")).toBe("1,234.5");
});

it("localizes mixed digits without removing leading zeros", () => {
  expect(localizeDigits("۰1-٢۳", "en")).toBe("01-23");
  expect(localizeDigits("01-23", "fa")).toBe("۰۱-۲۳");
});
