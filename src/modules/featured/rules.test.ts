import { describe, expect, it } from "vitest";
import { consumeRateLimit, type RateLimitStore } from "@/lib/rate-limit";
import {
  FEATURED_CLICK_RATE_LIMIT,
  MAX_FEATURED_ITEMS,
  featuredClickBucket,
  isFeaturedTournamentEligible,
  isWindowActive,
  selectFeaturedItems,
  type FeaturedCandidate,
  type FeaturedKindValue,
  type FeaturedTournamentState,
} from "./rules";

const now = new Date("2026-12-29T12:00:00.000Z");

function tournament(overrides: Partial<FeaturedTournamentState> = {}): FeaturedTournamentState {
  return {
    status: "PUBLISHED",
    endsAt: new Date(now.getTime() + 3_600_000),
    seatsFull: false,
    ...overrides,
  };
}

function candidate(
  id: string,
  overrides: Partial<Omit<FeaturedCandidate, "tournament">> & { tournament?: Partial<FeaturedTournamentState> } = {},
): FeaturedCandidate {
  const { tournament: tournamentOverrides, ...rest } = overrides;
  return {
    id,
    kind: "FEATURED",
    sortOrder: 0,
    startsAt: new Date(now.getTime() - 60_000),
    endsAt: new Date(now.getTime() + 60_000),
    tournament: tournament(tournamentOverrides),
    ...rest,
  };
}

describe("featured display window", () => {
  it("includes both endpoints of the window", () => {
    const window = {
      startsAt: new Date("2026-12-29T10:00:00.000Z"),
      endsAt: new Date("2026-12-29T14:00:00.000Z"),
    };
    expect(isWindowActive(window, window.startsAt)).toBe(true);
    expect(isWindowActive(window, window.endsAt)).toBe(true);
    expect(isWindowActive(window, now)).toBe(true);
  });

  it("excludes instants before the start or after the end", () => {
    const window = {
      startsAt: new Date("2026-12-29T10:00:00.000Z"),
      endsAt: new Date("2026-12-29T14:00:00.000Z"),
    };
    expect(isWindowActive(window, new Date("2026-12-29T09:59:59.999Z"))).toBe(false);
    expect(isWindowActive(window, new Date("2026-12-29T14:00:00.001Z"))).toBe(false);
  });
});

describe("featured tournament eligibility", () => {
  it("requires a published tournament that has not ended with free seats", () => {
    expect(isFeaturedTournamentEligible(tournament(), now)).toBe(true);
    expect(isFeaturedTournamentEligible(tournament({ status: "DRAFT" }), now)).toBe(false);
    expect(isFeaturedTournamentEligible(tournament({ status: "CANCELED" }), now)).toBe(false);
    expect(isFeaturedTournamentEligible(tournament({ seatsFull: true }), now)).toBe(false);
    expect(isFeaturedTournamentEligible(tournament({ endsAt: new Date(now.getTime() - 1) }), now)).toBe(false);
  });

  it("treats a tournament ending exactly now as still eligible", () => {
    expect(isFeaturedTournamentEligible(tournament({ endsAt: new Date(now.getTime()) }), now)).toBe(true);
  });
});

describe("selectFeaturedItems", () => {
  it("filters inactive windows and ineligible tournaments", () => {
    const items = [
      candidate("active"),
      candidate("scheduled", { startsAt: new Date(now.getTime() + 60_000) }),
      candidate("ended-window", { endsAt: new Date(now.getTime() - 60_000) }),
      candidate("draft", { tournament: { status: "DRAFT" } }),
      candidate("full", { tournament: { seatsFull: true } }),
      candidate("past", { tournament: { endsAt: new Date(now.getTime() - 1) } }),
    ];
    expect(selectFeaturedItems(items, now).map((item) => item.id)).toEqual(["active"]);
  });

  it("orders by sortOrder then id and does not mutate the input", () => {
    const items = [
      candidate("b", { sortOrder: 2 }),
      candidate("a", { sortOrder: 1 }),
      candidate("c", { sortOrder: 0 }),
      candidate("a2", { sortOrder: 1, kind: "PROMOTED" as FeaturedKindValue }),
    ];
    const originalOrder = items.map((item) => item.id);
    expect(selectFeaturedItems(items, now).map((item) => item.id)).toEqual(["c", "a", "a2", "b"]);
    expect(items.map((item) => item.id)).toEqual(originalOrder);
  });

  it("caps the strip at eight items", () => {
    const items = Array.from({ length: 12 }, (_, index) => candidate(`item-${index}`, { sortOrder: index }));
    const selected = selectFeaturedItems(items, now);
    expect(MAX_FEATURED_ITEMS).toBe(8);
    expect(selected).toHaveLength(8);
    expect(selected.map((item) => item.sortOrder)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("featured click rate limit", () => {
  it("builds a bucket scoped to client IP and item", () => {
    expect(featuredClickBucket("203.0.113.5", "item-1")).toBe("featured-click:203.0.113.5:item-1");
    expect(featuredClickBucket("203.0.113.5", "item-1")).not.toBe(featuredClickBucket("203.0.113.5", "item-2"));
    expect(featuredClickBucket("203.0.113.5", "item-1")).not.toBe(featuredClickBucket("203.0.113.6", "item-1"));
  });

  it("allows 30 clicks per IP and item in 15 minutes, then blocks", async () => {
    const events: Array<{ bucket: string; at: Date }> = [];
    const store: RateLimitStore = {
      async count(bucket, since) {
        return events.filter((event) => event.bucket === bucket && event.at.getTime() > since.getTime()).length;
      },
      async record(bucket, at) {
        events.push({ bucket, at: new Date(at) });
      },
      async prune(before) {
        for (let index = events.length - 1; index >= 0; index -= 1) {
          if (events[index].at.getTime() <= before.getTime()) events.splice(index, 1);
        }
      },
    };
    const bucket = featuredClickBucket("203.0.113.5", "item-1");
    for (let click = 0; click < FEATURED_CLICK_RATE_LIMIT.limit; click += 1) {
      expect((await consumeRateLimit(store, bucket, FEATURED_CLICK_RATE_LIMIT, now)).allowed).toBe(true);
    }
    const blocked = await consumeRateLimit(store, bucket, FEATURED_CLICK_RATE_LIMIT, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(15 * 60);

    const otherItem = featuredClickBucket("203.0.113.5", "item-2");
    expect((await consumeRateLimit(store, otherItem, FEATURED_CLICK_RATE_LIMIT, now)).allowed).toBe(true);
  });
});
