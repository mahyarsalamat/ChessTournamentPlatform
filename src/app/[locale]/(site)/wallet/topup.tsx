"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { formatNumber, localizeDigits } from "@/lib/numbers";
import { parseTopup, TOPUP_MIN, TOPUP_MAX } from "@/modules/wallet/calc";

function Submit({ valid }: { valid: boolean }) {
  const { pending } = useFormStatus();
  const t = useTranslations("wallet");
  return <button className="action w-full" disabled={pending || !valid}>{t("topup")}</button>;
}

export function Topup({ action }: { action: (data: FormData) => Promise<void> }) {
  const locale = useLocale();
  const t = useTranslations("wallet");
  const [amount, setAmount] = useState("");
  const parsed = parseTopup(amount);
  return <form className="space-y-3" action={action}>
    <div>
      <label className="field-label" htmlFor="amount">{t("amount")}</label>
      <input id="amount" name="amount" className="field" inputMode="numeric" required maxLength={12}
        value={amount} onChange={event => setAmount(localizeDigits(event.target.value, locale))}
        aria-describedby="range" aria-invalid={!!amount && parsed === null} />
      <p id="range" className="mt-1 text-sm text-muted-foreground">{t("range", {
        min: formatNumber(TOPUP_MIN, locale), max: formatNumber(TOPUP_MAX, locale),
      })}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      {[100_000, 500_000, 1_000_000].map(value => <button key={value} type="button"
        className="action-outline grow rounded-full aria-pressed:border-primary aria-pressed:bg-soft"
        aria-pressed={parsed === value} onClick={() => setAmount(localizeDigits(String(value), locale))}>
        {formatNumber(value, locale)}
      </button>)}
    </div>
    <Submit valid={parsed !== null} />
  </form>;
}
