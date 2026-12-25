import { LogIn } from "lucide-react";
import { useTranslations } from "next-intl";
import { Placeholder } from "@/components/placeholder";

export default function Login() {
  const t = useTranslations("auth");
  return <Placeholder title={t("login")} icon={LogIn} />;
}
