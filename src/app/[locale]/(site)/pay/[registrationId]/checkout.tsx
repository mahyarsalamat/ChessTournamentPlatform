"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/lib/i18n/navigation";

function PayButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("entry");
  return <button className="action w-full" disabled={pending}>{t("payOnline")}</button>;
}

export function Checkout({ expiresAt, tournament, action }: {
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
    <PayButton />
  </form>;
}
