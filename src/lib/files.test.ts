import { describe, expect, it } from "vitest";
import {
  buildContentDisposition,
  safeFileMime,
  safeHttpUrl,
  telegramUrl,
} from "./files";

describe("file response helpers", () => {
  it("builds inline and attachment dispositions with a UTF-8 filename", () => {
    const inline = buildContentDisposition("inline", "آیین‌نامه (نمونه).pdf");
    expect(inline.startsWith('inline; filename="')).toBe(true);
    expect(inline).toContain("filename*=UTF-8''");
    expect(inline).toContain("%D8%A2%DB%8C%DB%8C%D9%86");
    const download = buildContentDisposition("attachment", "poster.png");
    expect(download).toBe('attachment; filename="poster.png"; filename*=UTF-8\'\'poster.png');
  });

  it("strips header-breaking characters from filenames", () => {
    const disposition = buildContentDisposition("inline", "a\r\nb.txt");
    expect(disposition).not.toContain("\r");
    expect(disposition).not.toContain("\n");
  });

  it("serves only allow-listed MIME types", () => {
    expect(safeFileMime("application/pdf")).toBe("application/pdf");
    expect(safeFileMime("text/html")).toBe("application/octet-stream");
    expect(safeFileMime("image/svg+xml")).toBe("application/octet-stream");
  });

  it("accepts only http(s) external URLs", () => {
    expect(safeHttpUrl("https://chess-results.com/tnr1.aspx")).toBe("https://chess-results.com/tnr1.aspx");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("data:text/html,hi")).toBeNull();
    expect(safeHttpUrl("  ")).toBeNull();
  });

  it("normalizes Telegram usernames and links", () => {
    expect(telegramUrl("@meydan_sample")).toBe("https://t.me/meydan_sample");
    expect(telegramUrl("meydan_sample")).toBe("https://t.me/meydan_sample");
    expect(telegramUrl("https://t.me/meydan_sample")).toBe("https://t.me/meydan_sample");
    expect(telegramUrl("https://evil.example/meydan")).toBeNull();
    expect(telegramUrl("bad name")).toBeNull();
    expect(telegramUrl(null)).toBeNull();
  });
});
