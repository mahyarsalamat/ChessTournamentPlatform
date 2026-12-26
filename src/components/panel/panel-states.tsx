import { ShieldAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export async function PanelDenied() {
  const t = await getTranslations("panel");
  return (
    <Card className="mx-auto w-full max-w-lg gap-7 py-9 text-center shadow-[0_8px_32px_#10251a08] sm:py-11">
      <CardHeader className="gap-3">
        <div className="mb-2 grid size-16 place-items-center rounded-xl bg-soft text-primary">
          <ShieldAlert size={34} strokeWidth={1.7} aria-hidden />
        </div>
        <CardTitle>{t("accessDenied")}</CardTitle>
        <CardDescription>{t("accessDeniedText")}</CardDescription>
      </CardHeader>
      <CardContent className="sm:px-11">
        <Link href="/profile" className="action-outline">
          {t("profile")}
        </Link>
      </CardContent>
    </Card>
  );
}

export async function PanelNotFound() {
  const t = await getTranslations("panel");
  return (
    <div className="mx-auto w-full max-w-lg rounded-xl border bg-card p-8 text-center shadow-sm">
      <h1 className="text-2xl font-bold">{t("notFoundTitle")}</h1>
      <p className="mt-3 leading-7 text-muted-foreground">{t("notFoundText")}</p>
      <Link href="/panel/organizer" className="action-outline mt-6">
        {t("backToPanel")}
      </Link>
    </div>
  );
}
