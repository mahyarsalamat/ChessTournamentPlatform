import { prismaRateLimitStore, checkRateLimit, consumeRateLimit, recordRateLimitHit, type RateLimitRule } from "@/lib/rate-limit";
import { normalizeUsername } from "./username";

/** 5 failures per 15 minutes, checked separately per username and per IP. */
export const LOGIN_FAILURE_RULE: RateLimitRule = { limit: 5, windowMs: 15 * 60_000 };
export const SIGNUP_START_RULE: RateLimitRule = { limit: 20, windowMs: 10 * 60_000 };
export const SIGNUP_COMPLETE_RULE: RateLimitRule = { limit: 10, windowMs: 10 * 60_000 };
export const USERNAME_CHECK_RULE: RateLimitRule = { limit: 60, windowMs: 60_000 };

export function loginBuckets(username: string, ip: string): [string, string] {
  return [`login:user:${normalizeUsername(username).slice(0, 64)}`, `login:ip:${ip.slice(0, 64)}`];
}

export async function isLoginRateLimited(username: string, ip: string, now: Date = new Date()): Promise<boolean> {
  const buckets = loginBuckets(username, ip);
  const results = await Promise.all(
    buckets.map((bucket) => checkRateLimit(prismaRateLimitStore, bucket, LOGIN_FAILURE_RULE, now)),
  );
  return results.some((result) => !result.allowed);
}

export async function recordLoginFailure(username: string, ip: string, now: Date = new Date()): Promise<void> {
  for (const bucket of loginBuckets(username, ip)) {
    await recordRateLimitHit(prismaRateLimitStore, bucket, now);
  }
}

export async function allowSignupStart(ip: string, now: Date = new Date()): Promise<boolean> {
  return (await consumeRateLimit(prismaRateLimitStore, `signup:start:ip:${ip}`, SIGNUP_START_RULE, now)).allowed;
}

export async function allowSignupComplete(ip: string, now: Date = new Date()): Promise<boolean> {
  return (await consumeRateLimit(prismaRateLimitStore, `signup:complete:ip:${ip}`, SIGNUP_COMPLETE_RULE, now)).allowed;
}

export async function allowUsernameCheck(ip: string, now: Date = new Date()): Promise<boolean> {
  return (await consumeRateLimit(prismaRateLimitStore, `username-check:ip:${ip}`, USERNAME_CHECK_RULE, now)).allowed;
}
