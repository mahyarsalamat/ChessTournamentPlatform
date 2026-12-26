import { getTranslations } from "next-intl/server";

export default async function PanelLoading() {
  const t = await getTranslations("panel");
  return (
    <div className="w-full space-y-4" role="status" aria-label={t("loading")}>
      <div className="h-9 w-48 animate-pulse rounded-md bg-soft" />
      <div className="h-40 animate-pulse rounded-xl bg-soft" />
      <div className="h-40 animate-pulse rounded-xl bg-soft" />
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
}
