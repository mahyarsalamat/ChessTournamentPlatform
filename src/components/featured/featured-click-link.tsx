"use client";

import type { ReactNode } from "react";
import { Link } from "@/lib/i18n/navigation";

type FeaturedClickLinkProps = {
  itemId: string;
  href: string;
  className?: string;
  tabIndex?: number;
  children: ReactNode;
};

/**
 * Link used by the featured strip. Sends a small click beacon (fire-and-forget)
 * before the browser follows the link to the tournament page.
 */
export function FeaturedClickLink({ itemId, href, className, tabIndex, children }: FeaturedClickLinkProps) {
  function recordClick() {
    const url = `/api/featured/${encodeURIComponent(itemId)}/click`;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        if (navigator.sendBeacon(url)) return;
      }
    } catch {
      // Fall through to fetch below.
    }
    try {
      void fetch(url, { method: "POST", keepalive: true });
    } catch {
      // Counting a click must never block navigation.
    }
  }

  return (
    <Link
      href={href}
      className={className}
      tabIndex={tabIndex}
      onClick={(event) => {
        if (event.defaultPrevented) return;
        recordClick();
      }}
    >
      {children}
    </Link>
  );
}
