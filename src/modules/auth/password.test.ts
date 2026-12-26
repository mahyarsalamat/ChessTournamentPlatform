import { describe, expect, it } from "vitest";
import { PASSWORD_MAX_LENGTH, isCommonPassword, passwordStrength } from "./password";
import { passwordSchema } from "./schemas";

const codeOf = (value: string): string | undefined => passwordSchema.safeParse(value).error?.issues[0]?.message;

describe("passwordSchema", () => {
  it("accepts a password of at least 8 characters that is not common", () => {
    expect(passwordSchema.safeParse("Quiet.Harbor.42").success).toBe(true);
    expect(passwordSchema.safeParse("abcdefgh").success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(PASSWORD_MAX_LENGTH)).success).toBe(true);
  });

  it("rejects short passwords", () => {
    expect(codeOf("")).toBe("passwordLength");
    expect(codeOf("seven77")).toBe("passwordLength");
  });

  it("rejects passwords longer than 128 characters", () => {
    expect(codeOf("a".repeat(PASSWORD_MAX_LENGTH + 1))).toBe("passwordTooLong");
  });

  it("rejects common passwords regardless of case", () => {
    for (const value of ["12345678", "Password", "PASSWORD123", "Qwerty123", "iloveyou1", "Chess123", "Demo1234"]) {
      expect(passwordSchema.safeParse(value).success).toBe(false);
      expect(codeOf(value)).toBe("passwordCommon");
    }
  });

  it("keeps the blocklist large enough to cover common choices", () => {
    expect(isCommonPassword("Password")).toBe(true);
    expect(isCommonPassword("correct-horse-battery")).toBe(false);
  });
});

describe("passwordStrength (advisory only)", () => {
  it("scores empty, short, repeated and common passwords as zero or weak", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abc")).toBe(1);
    expect(passwordStrength("12345678")).toBe(1);
    expect(passwordStrength("aaaaaaaaaaaa")).toBe(1);
  });

  it("increases with length and character variety", () => {
    expect(passwordStrength("abcdefgh")).toBe(1);
    expect(passwordStrength("abcdefghijkl")).toBe(2);
    expect(passwordStrength("abcdefghijklmnop")).toBe(3);
    expect(passwordStrength("Quiet.Harbor.42")).toBe(4);
  });

  it("never blocks a schema-valid password", () => {
    const candidate = "onlylowercase";
    expect(passwordStrength(candidate)).toBeGreaterThanOrEqual(1);
    expect(passwordSchema.safeParse(candidate).success).toBe(true);
  });
});
