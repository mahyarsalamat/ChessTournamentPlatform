import { describe, expect, it } from "vitest";
import { normalizeUsername, isValidUsername } from "./username";
import { usernameSchema } from "./schemas";

describe("normalizeUsername", () => {
  it("trims surrounding whitespace and lowercases", () => {
    expect(normalizeUsername("  Ali.Reza_01  ")).toBe("ali.reza_01");
  });

  it("leaves already-normalized values unchanged", () => {
    expect(normalizeUsername("player_1")).toBe("player_1");
  });
});

describe("usernameSchema", () => {
  it("accepts and normalizes 3 to 20 characters of a-z, 0-9, underscore and dot", () => {
    expect(usernameSchema.parse("  Player.One_1 ")).toBe("player.one_1");
    expect(usernameSchema.parse("abc")).toBe("abc");
    expect(usernameSchema.parse("a".repeat(20))).toBe("a".repeat(20));
  });

  it("rejects too-short and too-long usernames", () => {
    expect(usernameSchema.safeParse("ab").success).toBe(false);
    expect(usernameSchema.safeParse("a".repeat(21)).success).toBe(false);
    expect(usernameSchema.safeParse("   ").success).toBe(false);
  });

  it("rejects characters outside a-z, 0-9, underscore and dot", () => {
    for (const value of ["علی", "ali reza", "ali-reza", "ali@example", "ali/1"]) {
      expect(usernameSchema.safeParse(value).success).toBe(false);
    }
  });

  it("exposes stable error codes for the client", () => {
    expect(usernameSchema.safeParse("ab").error?.issues[0]?.message).toBe("usernameLength");
    expect(usernameSchema.safeParse("ali reza").error?.issues[0]?.message).toBe("usernameChars");
  });

  it("isValidUsername agrees with the schema", () => {
    expect(isValidUsername(" Good_Name.1 ")).toBe(true);
    expect(isValidUsername("no spaces")).toBe(false);
  });
});
