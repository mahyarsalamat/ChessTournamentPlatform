import { Wallet } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Placeholder } from "@/components/placeholder";
import { requireUser } from "@/lib/auth/guards";

export default async function WalletPage() {
  const locale = await getLocale();
  await requireUser(`/${locale}/wallet`);
  const t = await getTranslations("wallet");
  return <Placeholder title={t("title")} icon={Wallet} />;
}
