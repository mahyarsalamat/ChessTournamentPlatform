"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef } from "react";
import { themeScript } from "@/lib/theme";

export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: themeScript }}
    />
  );
}

export function ThemeToggle() {
  const t = useTranslations("common");
  const selected = useRef(false);

  useLayoutEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    // Next can mount the root on the client for a 404 without executing head scripts.
    try {
      const stored = localStorage.getItem("theme");
      if (stored === "light" || stored === "dark") {
        document.documentElement.dataset.theme = stored;
        return;
      }
    } catch { /* Storage may be disabled. */ }

    function followSystem() {
      if (selected.current) return;
      document.documentElement.dataset.theme = system.matches ? "dark" : "light";
    }
    followSystem();
    system.addEventListener("change", followSystem);
    return () => system.removeEventListener("change", followSystem);
  }, []);

  function toggle() {
    const root = document.documentElement;
    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = theme;
    selected.current = true;
    try { localStorage.setItem("theme", theme); } catch { /* Keep the current tab usable. */ }
  }

  return (
    <button type="button" className="control" onClick={toggle}>
      <span className="dark:hidden" title={t("dark")}>
        <Moon size={20} aria-hidden /><span className="sr-only">{t("dark")}</span>
      </span>
      <span className="hidden dark:block" title={t("light")}>
        <Sun size={20} aria-hidden /><span className="sr-only">{t("light")}</span>
      </span>
    </button>
  );
}
