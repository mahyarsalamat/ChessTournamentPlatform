import { BookOpen, ChessKnight, Info, LogIn, Newspaper } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/lib/i18n/navigation";
import type { Calendar } from "@/lib/dates";
import { Navigation } from "./navigation";
import { Preferences } from "./preferences";

export function DemoBanner() {
  const t = useTranslations("common");
  if (process.env.NEXT_PUBLIC_DEMO !== "true") return null;
  return (
    <aside className="flex items-center justify-center gap-2 bg-soft px-3 py-2 text-center text-sm text-primary">
      <Info size={16} aria-hidden />
      {t("demo")}
    </aside>
  );
}

export function Header({ calendar }: { calendar: Calendar }) {
  const t = useTranslations();
  return (
    <header className="checkerboard border-b bg-card">
      <div className="shell flex min-h-18 items-center justify-between gap-2 lg:min-h-21">
        <Link href="/" className="flex items-center gap-3 rounded-md font-bold sm:text-xl" aria-label={t("common.brand")}>
          <span className="grid size-11 place-items-center rounded-md bg-primary text-primary-foreground">
            <ChessKnight size={27} aria-hidden />
          </span>
          <span className="hidden sm:block">{t("common.brand")}</span>
        </Link>
        <Navigation />
        <div className="flex items-center gap-2 sm:gap-4">
          <Preferences calendar={calendar} />
          <span className="hidden h-6 border-s sm:block" aria-hidden />
          <Link href="/login" className="action">
            <LogIn size={18} className="hidden sm:block rtl:-scale-x-100" aria-hidden />
            {t("nav.login")}
          </Link>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  const t = useTranslations();
  return (
    <footer className="border-t bg-card text-sm text-muted-foreground">
      <div className="shell flex min-h-18 items-center justify-center gap-5 sm:justify-between">
        <span className="hidden items-center gap-2 font-bold sm:flex">
          <ChessKnight size={21} aria-hidden />{t("common.brand")}
        </span>
        <div className="flex items-center gap-5 sm:gap-8">
          <Link className="flex min-h-11 items-center gap-2 hover:text-primary" href="/demo-guide">
            <BookOpen size={17} aria-hidden />{t("nav.guide")}
          </Link>
          <Link className="flex min-h-11 items-center gap-2 hover:text-primary" href="/blog">
            <Newspaper size={17} aria-hidden />{t("nav.blog")}
          </Link>
        </div>
      </div>
    </footer>
  );
}
