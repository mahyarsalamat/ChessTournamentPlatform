"use client";

import { CalendarDays, Globe2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import type { Calendar } from "@/lib/dates";
import { usePathname } from "@/lib/i18n/navigation";
import { ThemeToggle } from "./theme-toggle";

export function Preferences({ calendar }: { calendar: Calendar }) {
  const t = useTranslations("common");
  const nextLocale = useLocale() === "fa" ? "en" : "fa";
  const nextCalendar = calendar === "jalali" ? "gregorian" : "jalali";
  const label = t("changeCalendar", { calendar: t(nextCalendar) });
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const router = useRouter();

  function changeCalendar() {
    document.cookie = `cal=${nextCalendar}; Path=/; Max-Age=31536000; SameSite=Lax`;
    router.refresh();
  }

  return (
    <div className="flex items-center sm:gap-1">
      {/* Load the new root document so its direction and pre-paint theme apply together. */}
      <a
        href={`/${nextLocale}${pathname === "/" ? "" : pathname}${query ? `?${query}` : ""}`}
        hrefLang={nextLocale}
        aria-label={`${t("shortLanguage")} ${t("language")}: ${t("switchLanguage")}`}
        title={t("switchLanguage")}
        className="control"
      >
        <Globe2 className="hidden sm:block" size={18} aria-hidden />
        <span lang={nextLocale} className="hidden sm:inline">{t("language")}</span>
        <span lang={nextLocale} className="font-bold sm:hidden">{t("shortLanguage")}</span>
      </a>
      <button type="button" className="control" onClick={changeCalendar} aria-label={`${t(calendar)}: ${label}`} title={label}>
        <CalendarDays size={18} aria-hidden />
        <span className="hidden min-[360px]:inline">{t(calendar)}</span>
      </button>
      <ThemeToggle />
    </div>
  );
}
