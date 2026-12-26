import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalizeIranianMobile } from "./phone";
import { emailInputSchema, signupAccountSchema, signupStartSchema } from "./schemas";
import { createSignupCookieToken, verifySignupCookieToken } from "./signup-cookie";

describe("normalizeIranianMobile", () => {
  it("normalizes Iranian mobile formats to 09xxxxxxxxx", () => {
    expect(normalizeIranianMobile("09121234567")).toBe("09121234567");
    expect(normalizeIranianMobile("+98 912 123 4567")).toBe("09121234567");
    expect(normalizeIranianMobile("00989121234567")).toBe("09121234567");
    expect(normalizeIranianMobile("989121234567")).toBe("09121234567");
    expect(normalizeIranianMobile("9121234567")).toBe("09121234567");
    expect(normalizeIranianMobile("۰۹۱۲ ۱۲۳ ۴۵۶۷")).toBe("09121234567");
  });

  it("rejects landlines, wrong prefixes and junk", () => {
    for (const value of ["02112345678", "08121234567", "0912123456", "091212345678", "abc", ""]) {
      expect(normalizeIranianMobile(value)).toBeNull();
    }
  });
});

describe("signup start validation", () => {
  it("accepts phone and email contacts", () => {
    expect(signupStartSchema.parse({ method: "phone", value: "+98 912 000 0000" })).toEqual({
      method: "phone",
      value: "09120000000",
    });
    expect(signupStartSchema.parse({ method: "email", value: "  User@Example.COM " })).toEqual({
      method: "email",
      value: "user@example.com",
    });
    expect(emailInputSchema.safeParse("not-an-email").success).toBe(false);
  });
});

describe("signup account validation", () => {
  it("normalizes the username and requires matching passwords", () => {
    const parsed = signupAccountSchema.parse({
      username: "  New_Player ",
      password: "Quiet.Harbor.42",
      repeatPassword: "Quiet.Harbor.42",
    });
    expect(parsed.username).toBe("new_player");
  });

  it("reports a matching message code when the passwords differ", () => {
    const result = signupAccountSchema.safeParse({
      username: "new_player",
      password: "Quiet.Harbor.42",
      repeatPassword: "Quiet.Harbor.43",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((issue) => issue.message === "passwordMismatch")).toBe(true);
  });
});

describe("signup step-1 signed cookie", () => {
  const previous = process.env.SESSION_SECRET;

  beforeAll(() => {
    process.env.SESSION_SECRET = "test-secret-for-signup-cookie";
  });

  afterAll(() => {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  });

  it("round-trips contact info for 15 minutes and rejects tampering", () => {
    const now = Date.UTC(2026, 11, 26, 12, 0, 0);
    const token = createSignupCookieToken({ method: "phone", value: "09121234567" }, now);
    expect(verifySignupCookieToken(token, now + 14 * 60 * 1000)).toEqual({
      method: "phone",
      value: "09121234567",
      exp: now + 15 * 60 * 1000,
    });
    expect(verifySignupCookieToken(token, now + 15 * 60 * 1000)).toBeNull();

    const [payload, signature] = token.split(".");
    const tampered = `${payload}.${signature.slice(0, -1)}${signature.endsWith("A") ? "B" : "A"}`;
    expect(verifySignupCookieToken(tampered, now)).toBeNull();
    expect(verifySignupCookieToken(`${payload}x.${signature}`, now)).toBeNull();
    expect(verifySignupCookieToken(undefined, now)).toBeNull();
  });
});
