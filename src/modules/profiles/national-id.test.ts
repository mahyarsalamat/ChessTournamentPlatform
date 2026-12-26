import { describe, expect, it } from "vitest";
import {
  isValidIranianNationalId,
  maskNationalId,
  normalizeNationalId,
} from "./national-id";
import { encryptNationalId, decryptNationalId, loadNationalIdKey } from "./national-id-crypto";

describe("Iranian national ID", () => {
  it("normalizes Persian/Arabic digits, spaces and dashes", () => {
    expect(normalizeNationalId("۰۴۹-۹۳۷ ۰۸۹۹")).toBe("0499370899");
    expect(normalizeNationalId("٠٤٩٩٣٧٠٨٩٩")).toBe("0499370899");
  });

  it("accepts valid check digits, including with Persian digits and separators", () => {
    expect(isValidIranianNationalId("0499370899")).toBe(true);
    expect(isValidIranianNationalId("0012345679")).toBe(true);
    expect(isValidIranianNationalId("0084575948")).toBe(true);
    expect(isValidIranianNationalId("۰۴۹۹۳۷۰۸۹۹")).toBe(true);
    expect(isValidIranianNationalId("049-937-0899")).toBe(true);
  });

  it("rejects wrong check digits, wrong lengths and repeated digits", () => {
    expect(isValidIranianNationalId("0499370898")).toBe(false);
    expect(isValidIranianNationalId("0012345678")).toBe(false);
    expect(isValidIranianNationalId("049937089")).toBe(false);
    expect(isValidIranianNationalId("04993708990")).toBe(false);
    expect(isValidIranianNationalId("1111111111")).toBe(false);
    expect(isValidIranianNationalId("")).toBe(false);
    expect(isValidIranianNationalId("abcdefghij")).toBe(false);
  });

  it("masks the middle five digits, keeping the first three and last two", () => {
    expect(maskNationalId("0499370899")).toBe("049*****99");
    expect(maskNationalId("049-937-0899")).toBe("049*****99");
    expect(maskNationalId("123")).toBe("*****");
  });
});

describe("national ID encryption (AES-256-GCM)", () => {
  const key = Buffer.alloc(32, 7);

  it("round-trips with a fresh IV per encryption", () => {
    const first = encryptNationalId("0499370899", key);
    const second = encryptNationalId("0499370899", key);
    expect(first).not.toBe(second);
    expect(first.startsWith("v1.")).toBe(true);
    expect(first).not.toContain("0499370899");
    expect(decryptNationalId(first, key)).toBe("0499370899");
    expect(decryptNationalId(second, key)).toBe("0499370899");
  });

  it("returns null for tampered data, wrong keys and malformed payloads", () => {
    const payload = encryptNationalId("0499370899", key);
    const [version, body] = payload.split(".");
    const bytes = Buffer.from(body, "base64url");
    bytes[bytes.length - 1] ^= 0xff;
    const tampered = `${version}.${bytes.toString("base64url")}`;

    expect(decryptNationalId(tampered, key)).toBeNull();
    expect(decryptNationalId(payload, Buffer.alloc(32, 8))).toBeNull();
    expect(decryptNationalId(`v2.${body}`, key)).toBeNull();
    expect(decryptNationalId("not-a-payload", key)).toBeNull();
    expect(decryptNationalId("", key)).toBeNull();
  });

  it("loads a 32-byte key from 64 hex characters or base64 and rejects other lengths", () => {
    const hex = "a".repeat(64);
    expect(loadNationalIdKey(hex).equals(Buffer.alloc(32, 0xaa))).toBe(true);
    expect(loadNationalIdKey(key.toString("base64")).equals(key)).toBe(true);
    expect(() => loadNationalIdKey("")).toThrow();
    expect(() => loadNationalIdKey("abcd")).toThrow();
    expect(() => loadNationalIdKey("a".repeat(62))).toThrow();
  });
});
