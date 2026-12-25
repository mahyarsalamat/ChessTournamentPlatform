"use client";

import { useTranslations } from "next-intl";

export default function PageError({ retry }: { retry: () => void }) {
  const t = useTranslations("errors");
  return (
    <section role="alert" className="space-y-5 text-center">
      <h1 className="text-2xl font-bold">{t("failed")}</h1>
      <button type="button" className="action" onClick={retry}>{t("retry")}</button>
    </section>
  );
}
