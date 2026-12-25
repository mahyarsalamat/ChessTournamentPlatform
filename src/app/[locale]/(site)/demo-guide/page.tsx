import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Placeholder } from "@/components/placeholder";

export default function DemoGuide() {
  const t = useTranslations("nav");
  return <Placeholder title={t("guide")} icon={BookOpen} />;
}
