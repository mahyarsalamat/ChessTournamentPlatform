import { ListChecks } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Placeholder } from "@/components/placeholder";
import { requireUser } from "@/lib/auth/guards";

export default async function RegistrationsPage() {
  const locale = await getLocale();
  await requireUser(`/${locale}/registrations`);
  const t = await getTranslations("nav");
  return <Placeholder title={t("registrations")} icon={ListChecks} />;
}
