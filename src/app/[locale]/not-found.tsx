import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/lib/i18n/navigation";
import { localizeDigits } from "@/lib/numbers";

export default function NotFound() {
  const t = useTranslations("errors");
  const locale = useLocale();
  return (
    <section className="space-y-4 text-center">
      <p className="text-4xl font-bold text-primary">{localizeDigits("404", locale)}</p>
      <h1 className="text-2xl font-bold">{t("notFound")}</h1>
      <p className="text-muted-foreground">{t("missing")}</p>
      <Link className="action" href="/">{t("home")}</Link>
    </section>
  );
}
