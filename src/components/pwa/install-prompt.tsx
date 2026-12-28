"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { useTranslations } from "next-intl";

const DISMISS_KEY = "tchess:install-prompt-dismissed";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type NavigatorWithStandalone = Navigator & { standalone?: boolean };

function isStandalone(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  return (navigator as NavigatorWithStandalone).standalone === true;
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const isIos = /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  return isIos && isSafari;
}

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDismissed(): void {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    // Storage may be disabled; the prompt stays hidden for this page view.
  }
}

const panelClass =
  "fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom)+0.75rem)] z-30 mx-auto max-w-md rounded-xl border bg-card p-4 text-foreground shadow-lg lg:bottom-4";

/**
 * Install prompt: uses `beforeinstallprompt` when the browser offers it, and
 * shows a Share -> Add to Home Screen hint on iOS Safari (which has no event).
 * Dismissal is remembered in localStorage; hidden when already standalone.
 */
export function InstallPrompt() {
  const t = useTranslations("common");
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (wasDismissed() || isStandalone()) return;

    if (isIosSafari()) {
      // Defer the reveal so the effect does not synchronously trigger a re-render.
      const timer = window.setTimeout(() => setIosHint(true), 0);
      return () => window.clearTimeout(timer);
    }

    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setPromptEvent(null);
      setIosHint(false);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function dismiss() {
    setDismissed(true);
    setPromptEvent(null);
    setIosHint(false);
    rememberDismissed();
  }

  async function install() {
    if (!promptEvent) return;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        setPromptEvent(null);
        setIosHint(false);
      } else {
        dismiss();
      }
    } catch {
      setPromptEvent(null);
    }
  }

  if (dismissed) return null;

  if (iosHint) {
    return (
      <aside className={panelClass} role="region" aria-label={t("install.iosTitle")}>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-soft text-primary">
            <Share size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-bold">{t("install.iosTitle")}</p>
            <p className="text-sm leading-6 text-muted-foreground">{t("install.iosText")}</p>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-soft px-3 py-1 text-xs font-bold text-primary">
              <Share size={13} aria-hidden />
              {t("install.iosAction")}
            </p>
          </div>
          <button
            type="button"
            className="control min-h-9 min-w-9 px-1.5"
            onClick={dismiss}
            aria-label={t("dismiss")}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      </aside>
    );
  }

  if (!promptEvent) return null;

  return (
    <aside className={panelClass} role="region" aria-label={t("install.title")}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-soft text-primary">
          <Download size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-bold">{t("install.title")}</p>
            <p className="text-sm leading-6 text-muted-foreground">{t("install.text")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="action min-h-10 px-4" onClick={() => void install()}>
              <Download size={17} aria-hidden />
              {t("install.install")}
            </button>
            <button type="button" className="action-outline min-h-10 px-3" onClick={dismiss}>
              {t("dismiss")}
            </button>
          </div>
        </div>
        <button
          type="button"
          className="control min-h-9 min-w-9 px-1.5"
          onClick={dismiss}
          aria-label={t("dismiss")}
        >
          <X size={18} aria-hidden />
        </button>
      </div>
    </aside>
  );
}
