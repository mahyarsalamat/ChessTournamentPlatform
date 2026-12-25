import { Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { Placeholder } from "@/components/placeholder";

export default function Tournaments() {
  const t = useTranslations("tournaments");
  return <Placeholder title={t("title")} icon={Trophy} />;
}
