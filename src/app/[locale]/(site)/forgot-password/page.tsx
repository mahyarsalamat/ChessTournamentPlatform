import { KeyRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/lib/i18n/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ForgotPasswordPage() {
  const t = await getTranslations("auth");
  return (
    <Card className="w-full max-w-md gap-6 py-8 text-center shadow-[0_8px_32px_#10251a08]">
      <CardHeader className="gap-3">
        <div className="mb-1 grid size-14 place-items-center rounded-xl bg-soft text-primary">
          <KeyRound size={27} strokeWidth={1.8} aria-hidden />
        </div>
        <CardTitle className="text-2xl">{t("forgotTitle")}</CardTitle>
        <CardDescription>{t("forgotBody")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link href="/login" className="action-outline w-full">
          {t("forgotBack")}
        </Link>
      </CardContent>
    </Card>
  );
}
