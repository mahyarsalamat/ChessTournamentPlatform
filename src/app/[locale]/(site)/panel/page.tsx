import { LayoutDashboard, ShieldAlert } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Placeholder } from "@/components/placeholder";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { Link } from "@/lib/i18n/navigation";

export default async function PanelPage() {
  const locale = await getLocale();
  try {
    await requireRole("ORGANIZER", `/${locale}/panel`);
  } catch (error) {
    if (!(error instanceof ForbiddenError)) throw error;
    const t = await getTranslations("errors");
    return (
      <Card className="w-full max-w-lg gap-7 py-9 text-center shadow-[0_8px_32px_#10251a08] sm:py-11">
        <CardHeader className="gap-3">
          <div className="mb-2 grid size-16 place-items-center rounded-xl bg-soft text-primary">
            <ShieldAlert size={34} strokeWidth={1.7} aria-hidden />
          </div>
          <CardTitle>{t("accessDenied")}</CardTitle>
          <CardDescription>{t("accessDeniedText")}</CardDescription>
        </CardHeader>
        <CardContent className="sm:px-11">
          <Link href="/profile" className="action-outline">
            {t("goProfile")}
          </Link>
        </CardContent>
      </Card>
    );
  }

  const t = await getTranslations("panel");
  return <Placeholder title={t("title")} icon={LayoutDashboard} />;
}
