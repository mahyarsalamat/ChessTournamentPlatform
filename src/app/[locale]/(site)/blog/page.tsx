import { Newspaper } from "lucide-react";
import { useTranslations } from "next-intl";
import { Placeholder } from "@/components/placeholder";

export default function Blog() {
  const t = useTranslations("nav");
  return <Placeholder title={t("blog")} icon={Newspaper} />;
}
