import { getTranslations } from "next-intl/server";
import { getPaymentProvider } from "@/lib/payments";

export async function DemoBadge({ fake = false }: { fake?: boolean }) {
  if (!fake && !getPaymentProvider().isSandbox) return null;
  const t = await getTranslations("entry");
  return <p className="w-fit rounded-md bg-amber-100 px-3 py-2 text-sm font-bold text-amber-950 dark:bg-amber-900 dark:text-amber-50">{t("demo")}</p>;
}
