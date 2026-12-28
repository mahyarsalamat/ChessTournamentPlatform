"use client";

import { House, Newspaper, Trophy, UserRound, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "home", icon: House },
  { href: "/tournaments", label: "tournaments", icon: Trophy },
  { href: "/blog", label: "blog", icon: Newspaper },
  { href: "/wallet", label: "wallet", icon: Wallet },
  { href: "/profile", label: "profile", icon: UserRound },
] as const;

export function Navigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  return (
    <nav
      aria-label={t("main")}
      className={mobile
        ? "bottom-nav fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t bg-card px-1 lg:hidden"
        : "hidden gap-1 lg:flex"}
    >
      {links.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center justify-center rounded-md hover:text-primary",
              mobile ? "my-1 h-16 flex-col gap-1 text-xs" : "min-h-11 gap-2 px-3 text-sm",
              active ? "bg-soft font-bold text-primary" : "text-muted-foreground",
            )}
          >
            <Icon size={mobile ? 21 : 17} aria-hidden />
            {t(label)}
          </Link>
        );
      })}
    </nav>
  );
}
