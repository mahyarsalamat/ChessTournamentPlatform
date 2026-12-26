import { prisma } from "./db";

export type RateLimitRule = { limit: number; windowMs: number };

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

/** Storage contract so the limiter can be unit-tested without a database. */
export type RateLimitStore = {
  count(bucket: string, since: Date): Promise<number>;
  record(bucket: string, at: Date): Promise<void>;
  /** Removes events older than any window could care about. */
  prune(before: Date): Promise<void>;
};

// The longest rule window is 15 minutes; keep one day for headroom and simple cleanup.
const RETENTION_MS = 24 * 60 * 60 * 1000;

async function windowCount(store: RateLimitStore, bucket: string, rule: RateLimitRule, now: Date): Promise<number> {
  const since = new Date(now.getTime() - rule.windowMs);
  await store.prune(new Date(now.getTime() - RETENTION_MS));
  return store.count(bucket, since);
}

function toResult(count: number, rule: RateLimitRule): RateLimitResult {
  const allowed = count < rule.limit;
  return {
    allowed,
    remaining: Math.max(0, rule.limit - count),
    retryAfterSeconds: allowed ? 0 : Math.ceil(rule.windowMs / 1000),
  };
}

/** Checks without consuming a slot. Use for failures that are recorded only after they happen. */
export async function checkRateLimit(
  store: RateLimitStore,
  bucket: string,
  rule: RateLimitRule,
  now: Date = new Date(),
): Promise<RateLimitResult> {
  return toResult(await windowCount(store, bucket, rule, now), rule);
}

export async function recordRateLimitHit(
  store: RateLimitStore,
  bucket: string,
  now: Date = new Date(),
): Promise<void> {
  await store.record(bucket, now);
}

/** Checks and consumes one slot for every call. Use for endpoints that count all requests. */
export async function consumeRateLimit(
  store: RateLimitStore,
  bucket: string,
  rule: RateLimitRule,
  now: Date = new Date(),
): Promise<RateLimitResult> {
  const count = await windowCount(store, bucket, rule, now);
  const result = toResult(count, rule);
  if (!result.allowed) return result;
  await store.record(bucket, now);
  return {
    allowed: true,
    remaining: Math.max(0, rule.limit - count - 1),
    retryAfterSeconds: 0,
  };
}

export const prismaRateLimitStore: RateLimitStore = {
  async count(bucket, since) {
    return prisma.rateLimitEvent.count({ where: { bucket, createdAt: { gt: since } } });
  },
  async record(bucket, at) {
    await prisma.rateLimitEvent.create({ data: { bucket, createdAt: at } });
  },
  async prune(before) {
    await prisma.rateLimitEvent.deleteMany({ where: { createdAt: { lte: before } } });
  },
};
