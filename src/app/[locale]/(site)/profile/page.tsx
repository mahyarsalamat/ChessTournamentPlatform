import { UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Placeholder } from "@/components/placeholder";

export default function Profile() {
  const t = useTranslations("panel");
  return <Placeholder title={t("profile")} icon={UserRound} />;
}
