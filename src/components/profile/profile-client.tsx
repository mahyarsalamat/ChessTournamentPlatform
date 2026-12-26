"use client";

import { AlertTriangle, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Calendar } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import type { ProvinceOption } from "@/modules/profiles/queries";
import type { ProfileSection } from "@/modules/profiles/schemas";
import type { OwnerProfile } from "@/modules/profiles/service";
import { ChessSection } from "./chess-section";
import { IdentitySection } from "./identity-section";
import { LocationSection } from "./location-section";
import { PreferencesSection } from "./preferences-section";

const INITIAL_DIRTY: Record<ProfileSection, boolean> = {
  identity: false,
  chess: false,
  location: false,
  preferences: false,
};

type ProfileClientProps = {
  username: string;
  initialProfile: OwnerProfile;
  provinces: ProvinceOption[];
  calendar: Calendar;
  locale: Locale;
  today: string;
  welcome: boolean;
};

export function ProfileClient({
  username,
  initialProfile,
  provinces,
  calendar,
  locale,
  today,
  welcome,
}: ProfileClientProps) {
  const t = useTranslations("profile");
  const [dirty, setDirty] = useState<Record<ProfileSection, boolean>>(INITIAL_DIRTY);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [showWelcome, setShowWelcome] = useState(welcome);
  const bypassGuardRef = useRef(false);
  const lastFocusRef = useRef<Element | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const stayButtonRef = useRef<HTMLButtonElement>(null);

  const handleDirtyChange = useCallback((section: ProfileSection, value: boolean) => {
    setDirty((current) => (current[section] === value ? current : { ...current, [section]: value }));
  }, []);

  const hasUnsavedChanges =
    dirty.identity || dirty.chess || dirty.location || dirty.preferences;

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (bypassGuardRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    }

    function onClick(event: MouseEvent) {
      if (bypassGuardRef.current) return;
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search &&
        url.hash !== window.location.hash
      ) {
        return;
      }
      if (url.href === window.location.href && !url.hash) return;

      event.preventDefault();
      event.stopPropagation();
      lastFocusRef.current = document.activeElement;
      setPendingHref(url.href);
    }

    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!pendingHref) return;
    stayButtonRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setPendingHref(null);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>("button, [href]");
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [pendingHref]);

  function stayOnPage() {
    setPendingHref(null);
    const previous = lastFocusRef.current;
    if (previous instanceof HTMLElement) {
      requestAnimationFrame(() => previous.focus());
    }
  }

  function leavePage() {
    if (!pendingHref) return;
    const target = pendingHref;
    bypassGuardRef.current = true;
    setPendingHref(null);
    window.location.assign(target);
  }

  function dismissWelcome() {
    setShowWelcome(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("welcome");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  return (
    <div className="w-full max-w-3xl space-y-5">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
        <p className="text-xs text-muted-foreground">{t("accountLabel", { username })}</p>
      </header>

      {showWelcome && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-soft p-4 text-sm text-primary"
        >
          <Sparkles size={20} className="shrink-0" aria-hidden />
          <p className="min-w-48 flex-1">{t("welcome")}</p>
          <button type="button" className="action-outline min-h-11 px-3" onClick={dismissWelcome}>
            {t("welcomeDismiss")}
          </button>
        </div>
      )}

      <IdentitySection
        initial={initialProfile}
        calendar={calendar}
        today={today}
        locale={locale}
        onDirtyChange={handleDirtyChange}
      />
      <ChessSection initial={initialProfile} locale={locale} onDirtyChange={handleDirtyChange} />
      <LocationSection
        initial={initialProfile}
        provinces={provinces}
        locale={locale}
        onDirtyChange={handleDirtyChange}
      />
      <PreferencesSection initial={initialProfile} locale={locale} onDirtyChange={handleDirtyChange} />

      {pendingHref && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) stayOnPage();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="unsaved-title"
            aria-describedby="unsaved-body"
            className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-xl"
          >
            <div className="mb-3 grid size-11 place-items-center rounded-full bg-soft text-primary">
              <AlertTriangle size={22} aria-hidden />
            </div>
            <h2 id="unsaved-title" className="text-lg font-bold">
              {t("unsavedTitle")}
            </h2>
            <p id="unsaved-body" className="mt-2 text-sm text-muted-foreground">
              {t("unsavedBody")}
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button ref={stayButtonRef} type="button" className="action-outline" onClick={stayOnPage}>
                {t("unsavedStay")}
              </button>
              <button type="button" className="action" onClick={leavePage}>
                {t("unsavedLeave")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
