import { describe, expect, it } from "vitest";
import {
  checkRateLimit,
  consumeRateLimit,
  recordRateLimitHit,
  type RateLimitRule,
  type RateLimitStore,
} from "./rate-limit";

type StoredEvent = { bucket: string; at: Date };

function createFakeStore() {
  const events: StoredEvent[] = [];
  const prunedBefore: Date[] = [];
  const store: RateLimitStore = {
    async count(bucket, since) {
      return events.filter((event) => event.bucket === bucket && event.at.getTime() > since.getTime()).length;
    },
    async record(bucket, at) {
      events.push({ bucket, at: new Date(at) });
    },
    async prune(before) {
      prunedBefore.push(before);
      for (let index = events.length - 1; index >= 0; index -= 1) {
        if (events[index].at.getTime() <= before.getTime()) events.splice(index, 1);
      }
    },
  };
  return { store, events, prunedBefore };
}

const rule: RateLimitRule = { limit: 2, windowMs: 60_000 };
const start = new Date("2026-12-26T10:00:00.000Z");

describe("rate limiter", () => {
  it("allows up to the limit and blocks after it within the window", async () => {
    const { store } = createFakeStore();
    expect((await consumeRateLimit(store, "bucket", rule, start)).allowed).toBe(true);
    expect((await consumeRateLimit(store, "bucket", rule, start)).allowed).toBe(true);

    const blocked = await consumeRateLimit(store, "bucket", rule, new Date(start.getTime() + 1_000));
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(60);
  });

  it("frees slots once events age out of the sliding window", async () => {
    const { store } = createFakeStore();
    await consumeRateLimit(store, "bucket", rule, start);
    await consumeRateLimit(store, "bucket", rule, start);

    const lastMsInsideWindow = new Date(start.getTime() + rule.windowMs - 1);
    expect((await consumeRateLimit(store, "bucket", rule, lastMsInsideWindow)).allowed).toBe(false);

    const boundary = new Date(start.getTime() + rule.windowMs);
    expect((await consumeRateLimit(store, "bucket", rule, boundary)).allowed).toBe(true);
  });

  it("keeps buckets independent", async () => {
    const { store } = createFakeStore();
    await consumeRateLimit(store, "a", rule, start);
    await consumeRateLimit(store, "a", rule, start);
    expect((await consumeRateLimit(store, "a", rule, start)).allowed).toBe(false);
    expect((await consumeRateLimit(store, "b", rule, start)).allowed).toBe(true);
  });

  it("check does not consume and record adds a hit", async () => {
    const { store, events } = createFakeStore();
    expect((await checkRateLimit(store, "login", rule, start)).allowed).toBe(true);
    expect(events).toHaveLength(0);

    await recordRateLimitHit(store, "login", start);
    await recordRateLimitHit(store, "login", start);
    expect(events).toHaveLength(2);

    const blocked = await checkRateLimit(store, "login", rule, start);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(60);
  });

  it("prunes events older than the 24h retention horizon", async () => {
    const { store, prunedBefore } = createFakeStore();
    await checkRateLimit(store, "bucket", rule, start);
    expect(prunedBefore[0].toISOString()).toBe(new Date(start.getTime() - 24 * 60 * 60 * 1000).toISOString());
  });

  it("reports remaining attempts without going negative", async () => {
    const { store } = createFakeStore();
    const first = await consumeRateLimit(store, "bucket", rule, start);
    expect(first.remaining).toBe(1);
    await recordRateLimitHit(store, "bucket", start);
    await recordRateLimitHit(store, "bucket", start);
    const extra = await consumeRateLimit(store, "bucket", rule, start);
    expect(extra.allowed).toBe(false);
    expect(extra.remaining).toBe(0);
  });
});
