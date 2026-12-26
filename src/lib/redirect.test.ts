import { describe, expect, it } from "vitest";
import { resolveNextPath, safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("accepts same-origin relative paths with query and hash", () => {
    expect(safeNextPath("/fa/wallet?tab=1#top")).toBe("/fa/wallet?tab=1#top");
    expect(safeNextPath("/en/tournaments/abc")).toBe("/en/tournaments/abc");
  });

  it("rejects external, protocol-relative and malformed destinations", () => {
    for (const value of [
      "https://evil.example/",
      "//evil.example/path",
      "/\\evil.example",
      "\\\\evil.example",
      "javascript:alert(1)",
      "wallet",
      "/fa\n/wallet",
      "/..//evil.example/path",
      "/wallet/..//evil.example",
      "",
      null,
      undefined,
    ]) {
      expect(safeNextPath(value)).toBeNull();
    }
  });

  it("rejects API and Next internals", () => {
    expect(safeNextPath("/api/auth/logout")).toBeNull();
    expect(safeNextPath("/_next/static/chunk.js")).toBeNull();
  });
});

describe("resolveNextPath", () => {
  it("falls back to the profile page when next is missing or unsafe", () => {
    expect(resolveNextPath(null, "fa")).toBe("/fa/profile");
    expect(resolveNextPath("https://evil.example", "en")).toBe("/en/profile");
    expect(resolveNextPath("//evil.example", "en")).toBe("/en/profile");
  });

  it("prefixes the locale to a validated relative path", () => {
    expect(resolveNextPath("/wallet?tab=1", "fa")).toBe("/fa/wallet?tab=1");
  });

  it("keeps a path that already starts with the requested locale", () => {
    expect(resolveNextPath("/en/wallet", "en")).toBe("/en/wallet");
    expect(resolveNextPath("/fa", "fa")).toBe("/fa");
  });

  it("maps the root path to the localized home", () => {
    expect(resolveNextPath("/", "fa")).toBe("/fa");
  });
});
