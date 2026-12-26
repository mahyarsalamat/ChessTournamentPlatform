import { describe, expect, it } from "vitest";
import {
  decodeTextFile,
  fileExtension,
  MAX_UPLOAD_BYTES,
  sanitizeOriginalName,
  UploadValidationError,
  validateUpload,
} from "./uploads";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38,
]);
const PDF_BYTES = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n");

function expectCode(run: () => unknown, code: string): void {
  try {
    run();
    throw new Error("Expected upload validation to fail");
  } catch (error) {
    expect(error).toBeInstanceOf(UploadValidationError);
    expect((error as UploadValidationError).code).toBe(code);
  }
}

describe("upload validation", () => {
  it("accepts allow-listed types by extension and real signature", () => {
    expect(validateUpload({ data: PDF_BYTES, originalName: "regulations.PDF", declaredMime: "application/pdf" })).toEqual({
      kind: "pdf",
      mime: "application/pdf",
      extension: "pdf",
      size: PDF_BYTES.byteLength,
      originalName: "regulations.PDF",
    });
    expect(validateUpload({ data: PNG_BYTES, originalName: "poster.png", declaredMime: "image/png" }).mime).toBe("image/png");
    expect(validateUpload({ data: JPG_BYTES, originalName: "photo.jpeg", declaredMime: "image/jpeg" }).mime).toBe("image/jpeg");
    expect(validateUpload({ data: WEBP_BYTES, originalName: "photo.webp", declaredMime: "image/webp" }).mime).toBe("image/webp");
    const text = validateUpload({ data: new TextEncoder().encode("برنامه (نمونه)"), originalName: "schedule.txt", declaredMime: "text/plain" });
    expect(text.kind).toBe("txt");
    expect(text.mime).toBe("text/plain");
  });

  it("ignores generic declared MIME types", () => {
    expect(validateUpload({ data: PDF_BYTES, originalName: "file.pdf", declaredMime: "application/octet-stream" }).kind).toBe("pdf");
    expect(validateUpload({ data: PDF_BYTES, originalName: "file.pdf", declaredMime: null }).kind).toBe("pdf");
  });

  it("rejects empty, oversized, unsupported and mismatched files", () => {
    expectCode(() => validateUpload({ data: new Uint8Array(), originalName: "empty.pdf" }), "EMPTY");
    expectCode(
      () => validateUpload({ data: new Uint8Array(MAX_UPLOAD_BYTES + 1), originalName: "big.pdf" }),
      "TOO_LARGE",
    );
    expectCode(() => validateUpload({ data: PDF_BYTES, originalName: "script.exe" }), "UNSUPPORTED_TYPE");
    expectCode(() => validateUpload({ data: PDF_BYTES, originalName: "noextension" }), "UNSUPPORTED_TYPE");
    expectCode(
      () => validateUpload({ data: PNG_BYTES, originalName: "poster.png", declaredMime: "application/pdf" }),
      "MIME_MISMATCH",
    );
  });

  it("checks the real bytes, not just the extension", () => {
    expectCode(() => validateUpload({ data: new TextEncoder().encode("not a pdf"), originalName: "fake.pdf" }), "INVALID_SIGNATURE");
    expectCode(() => validateUpload({ data: PDF_BYTES, originalName: "fake.png" }), "INVALID_SIGNATURE");
    expectCode(() => validateUpload({ data: PNG_BYTES, originalName: "fake.jpg" }), "INVALID_SIGNATURE");
    const fakeWebp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]);
    expectCode(() => validateUpload({ data: fakeWebp, originalName: "fake.webp" }), "INVALID_SIGNATURE");
  });

  it("requires valid UTF-8 text without binary control characters", () => {
    expectCode(() => validateUpload({ data: new TextEncoder().encode("hello\u0000world"), originalName: "a.txt" }), "INVALID_TEXT");
    expectCode(() => validateUpload({ data: new Uint8Array([0xff, 0xfe, 0xfd]), originalName: "a.txt" }), "INVALID_TEXT");
    expect(decodeTextFile(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]))).toBe("a");
    expect(decodeTextFile(new Uint8Array([0x61, 0x0a, 0x62]))).toBe("a\nb");
  });

  it("accepts a file exactly at the 4 MB limit", () => {
    const bytes = new Uint8Array(MAX_UPLOAD_BYTES);
    bytes.set(PNG_BYTES);
    expect(validateUpload({ data: bytes, originalName: "limit.png" }).size).toBe(MAX_UPLOAD_BYTES);
    expect(MAX_UPLOAD_BYTES).toBe(4 * 1024 * 1024);
  });

  it("sanitizes filenames and extracts lowercase extensions", () => {
    expect(sanitizeOriginalName("C:\\fake\\path\\regulations.pdf")).toBe("regulations.pdf");
    expect(sanitizeOriginalName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeOriginalName("bad\u0000name.txt")).toBe("badname.txt");
    expect(sanitizeOriginalName("   ")).toBe("file");
    expect(fileExtension("poster.JPG")).toBe("jpg");
    expect(fileExtension(".hidden")).toBe("");
    expect(fileExtension("no-dot")).toBe("");
  });
});
