"use client";

import {
  ChevronDown,
  LayoutDashboard,
  ListChecks,
  LogOut,
  UserRound,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useSession } from "@/lib/auth/client";
import { Link } from "@/lib/i18n/navigation";
import { navigateFullPage } from "@/lib/navigation";
import { hasRole } from "@/modules/auth/roles";

export function UserMenu() {
  const { user } = useSession();
  const t = useTranslations("nav");
  const auth = useTranslations("auth");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const itemClass =
    "flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-start text-sm hover:bg-soft hover:text-primary";
  const canUsePanel = hasRole(user.role, "ORGANIZER");

  async function logout() {
    setLoggingOut(true);
    setLogoutError(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("logout failed");
      navigateFullPage(`/${locale}`);
    } catch {
      setLoggingOut(false);
      setLogoutError(true);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="control max-w-44 gap-1.5 font-bold"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("accountMenu")}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-soft text-primary" aria-hidden>
          <UserRound size={17} />
        </span>
        <span className="hidden max-w-28 truncate sm:inline">{user.username}</span>
        <ChevronDown size={16} className={open ? "rotate-180 transition-transform" : "transition-transform"} aria-hidden />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t("accountMenu")}
          className="absolute end-0 top-full z-30 mt-1 w-64 rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-[0_12px_36px_#10251a1f]"
        >
          <p className="truncate px-3 pb-1.5 pt-1 text-xs text-muted-foreground">
            {t("loggedInAs", { username: user.username })}
          </p>
          <Link href="/profile" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
            <UserRound size={18} aria-hidden />
            {t("profile")}
          </Link>
          <Link href="/registrations" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
            <ListChecks size={18} aria-hidden />
            {t("registrations")}
          </Link>
          <Link href="/wallet" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
            <Wallet size={18} aria-hidden />
            {t("wallet")}
          </Link>
          {canUsePanel && (
            <Link href="/panel" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
              <LayoutDashboard size={18} aria-hidden />
              {t("panel")}
            </Link>
          )}
          <hr className="my-1.5 border-t" />
          <button
            type="button"
            role="menuitem"
            className={`${itemClass} disabled:opacity-60`}
            onClick={logout}
            disabled={loggingOut}
          >
            <LogOut size={18} aria-hidden />
            {loggingOut ? auth("loggingOut") : t("logout")}
          </button>
          {logoutError && (
            <p role="alert" className="px-3 pb-2 text-xs text-red-600 dark:text-red-400">
              {auth("logoutError")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
