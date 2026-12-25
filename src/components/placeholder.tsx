import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type PlaceholderProps = {
  title: string;
  icon: LucideIcon;
  children?: React.ReactNode;
};

export function Placeholder({ title, icon: Icon, children }: PlaceholderProps) {
  const t = useTranslations("common");
  return (
    <Card className="w-full max-w-lg gap-7 py-9 text-center shadow-[0_8px_32px_#10251a08] sm:py-11">
      <CardHeader className="gap-3">
        <div className="mb-2 grid size-16 place-items-center rounded-xl bg-soft text-primary">
          <Icon size={34} strokeWidth={1.7} aria-hidden />
        </div>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{t("comingSoon")}</CardDescription>
      </CardHeader>
      {children && <CardContent className="sm:px-11">{children}</CardContent>}
    </Card>
  );
}
