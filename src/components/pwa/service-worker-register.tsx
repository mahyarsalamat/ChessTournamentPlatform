"use client";

import { useEffect } from "react";

/**
 * Registers the hand-written service worker from /public/sw.js in production
 * only. Development keeps serving fresh assets without cache interference.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    function register() {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Registration can fail in private windows or restricted browsers; the app works without it.
      });
    }

    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
