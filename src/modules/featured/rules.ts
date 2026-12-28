import type { RateLimitRule } from "@/lib/rate-limit";

export const FEATURED_KINDS = ["FEATURED", "PROMOTED", "TOP_LEVEL"] as const;
export type FeaturedKindValue = (typeof FEATURED_KINDS)[number];

/** The public strip shows at most this many eligible items. */
export const MAX_FEATURED_ITEMS = 8;

/** Fixed-window rate limit applied per client IP and featured item id. */
export const FEATURED_CLICK_RATE_LIMIT: RateLimitRule = { limit: 30, windowMs: 15 * 60 * 1000 };

export function featuredClickBucket(ip: string, itemId: string): string {
  return `featured-click:${ip}:${itemId}`;
}

export type FeaturedWindow = { startsAt: Date; endsAt: Date };

/** A display window includes both endpoints (UTC instants). */
export function isWindowActive(window: FeaturedWindow, now: Date): boolean {
  return window.startsAt.getTime() <= now.getTime() && window.endsAt.getTime() >= now.getTime();
}

export type FeaturedTournamentState = {
  status: "DRAFT" | "PUBLISHED" | "CANCELED";
  endsAt: Date;
  seatsFull: boolean;
};

/**
 * Public eligibility: a tournament is published, not past (endsAt >= now) and
 * still has at least one free seat. A featured item additionally needs an
 * active display window; see `selectFeaturedItems`.
 */
export function isFeaturedTournamentEligible(state: FeaturedTournamentState, now: Date): boolean {
  return state.status === "PUBLISHED" && state.endsAt.getTime() >= now.getTime() && !state.seatsFull;
}

export type FeaturedCandidate = FeaturedWindow & {
  id: string;
  kind: FeaturedKindValue;
  sortOrder: number;
  tournament: FeaturedTournamentState;
};

/**
 * Filters candidates for the public strip and returns at most eight, ordered
 * by sortOrder (then id for stable ties). The input is not mutated.
 */
export function selectFeaturedItems<T extends FeaturedCandidate>(
  candidates: readonly T[],
  now: Date,
): T[] {
  return candidates
    .filter((item) => isWindowActive(item, now) && isFeaturedTournamentEligible(item.tournament, now))
    .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id))
    .slice(0, MAX_FEATURED_ITEMS);
}

export type FeaturedClickState = "recorded" | "rateLimited" | "notFound";
