"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/lib/i18n/navigation";
import { formatToman } from "@/lib/money";

function PayButtons({ walletAction, sufficient, balance }: WalletProps) {
  const { pending } = useFormStatus();
  const t = useTranslations("entry");
  const w = useTranslations("wallet");
  const locale = useLocale();
  return <>
    <button className="action w-full" disabled={pending}>{t("payOnline")}</button>
    <div className="space-y-3 border-t pt-4">
      <p className="flex flex-wrap justify-between gap-2">{w("balance")}<strong>{formatToman(balance, locale)}</strong></p>
      <button formAction={walletAction} className="action-outline w-full" disabled={pending || !sufficient}>{w("pay")}</button>
      {!sufficient && <div role="status" className="flex flex-wrap items-center justify-between gap-2">
        {w("insufficient")}<Link className="action-outline" href="/wallet">{w("topup")}</Link>
      </div>}
    </div>
  </>;
}

type WalletProps = { walletAction: () => Promise<void>; balance: number; sufficient: boolean };

export function Checkout({ expiresAt, tournament, action, ...wallet }: WalletProps & {
  expiresAt: number; tournament: string; action: () => Promise<void>;
}) {
  const t = useTranslations("entry");
  const locale = useLocale();
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const left = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setSeconds(left);
      if (left) timer = setTimeout(tick, 1000);
    }
    tick();
    return () => clearTimeout(timer);
  }, [expiresAt]);

  if (seconds === 0) return <div role="status">
    <p>{t("expired")}</p>
    <Link href={tournament} className="action-outline mt-3">{t("back")}</Link>
  </div>;
  const digits = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 });
  return <form action={action} className="space-y-4">
    <p className="flex justify-between gap-2 rounded-md bg-soft p-3">
      {t("timeLeft")}
      <bdi dir="ltr" role="timer" className="font-bold tabular-nums">
        {seconds !== null && `${digits.format(Math.floor(seconds / 60))}:${digits.format(seconds % 60)}`}
      </bdi>
    </p>
    <PayButtons {...wallet} />
  </form>;
}
