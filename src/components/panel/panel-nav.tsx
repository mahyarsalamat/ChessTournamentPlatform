"use client";

import { Coins, LayoutDashboard, ListOrdered, Newspaper, PlusCircle, Puzzle, Sparkles, Trophy, UserRound, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/lib/i18n/navigation";
import { cn } from "@/lib/utils";
import type { RoleValue } from "@/modules/auth/roles";

type NavItem = { href: string; labelKey: string; icon: typeof Trophy };

function itemsForRole(role: RoleValue): NavItem[] {
  const items: NavItem[] = [];
  items.push({ href: "/panel/organizer", labelKey: "nav.organizerTournaments", icon: Trophy });
  items.push({ href: "/panel/organizer/tournaments/new", labelKey: "nav.newTournament", icon: PlusCircle });
  items.push({ href: "/panel/organizer/profile", labelKey: "nav.organizerProfile", icon: UserRound });
  if (role === "ADMIN") {
    items.push({ href: "/panel/admin/users", labelKey: "nav.adminUsers", icon: Users });
    items.push({ href: "/panel/admin/tournaments", labelKey: "nav.adminTournaments", icon: ListOrdered });
    items.push({ href: "/panel/admin/registrations", labelKey: "nav.adminRegistrations", icon: LayoutDashboard });
    items.push({ href: "/panel/admin/money", labelKey: "nav.adminMoney", icon: Coins });
    items.push({ href: "/panel/admin/featured", labelKey: "nav.adminFeatured", icon: Sparkles });
    items.push({ href: "/panel/admin/blog", labelKey: "nav.adminBlog", icon: Newspaper });
    items.push({ href: "/panel/admin/puzzles", labelKey: "nav.adminPuzzles", icon: Puzzle });
  }
  return items;
}

export function PanelNav({ role }: { role: RoleValue }) {
  const t = useTranslations("panel");
  const pathname = usePathname() ?? "";
  const items = itemsForRole(role);

  const linkClass = (href: string) =>
    cn(
      "inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-bold",
      pathname === href || pathname.startsWith(`${href}/`)
        ? "bg-soft text-primary"
        : "text-foreground hover:bg-soft hover:text-primary",
    );

  return (
    <>
      <aside className="hidden lg:block" aria-label={t("title")}>
        <nav className="sticky top-24 flex flex-col gap-1 rounded-xl border bg-card p-3 shadow-sm">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className={linkClass(item.href)}>
                <Icon size={18} aria-hidden />
                {t(item.labelKey as "nav.organizerTournaments")}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="-mx-4 overflow-x-auto px-4 pb-1 lg:hidden">
        <nav className="flex gap-1" aria-label={t("title")}>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className={cn(linkClass(item.href), "shrink-0 border bg-card")}>
                <Icon size={17} aria-hidden />
                {t(item.labelKey as "nav.organizerTournaments")}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
