import { Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { Placeholder } from "@/components/placeholder";

export default function WalletPage() {
  const t = useTranslations("wallet");
  return <Placeholder title={t("title")} icon={Wallet} />;
}
