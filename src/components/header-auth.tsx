"use client";

import { LogIn } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSession } from "@/lib/auth/client";
import { Link } from "@/lib/i18n/navigation";
import { UserMenu } from "./user-menu";

export function HeaderAuth() {
  const { user } = useSession();
  const t = useTranslations("nav");
  if (user) return <UserMenu />;
  return (
    <Link href="/login" className="action">
      <LogIn size={18} className="hidden sm:block rtl:-scale-x-100" aria-hidden />
      {t("login")}
    </Link>
  );
}
