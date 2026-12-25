import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Placeholder } from "@/components/placeholder";

export default function Signup() {
  const t = useTranslations("auth");
  return <Placeholder title={t("signup")} icon={UserPlus} />;
}
