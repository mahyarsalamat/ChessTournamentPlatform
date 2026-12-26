/**
 * Shared upload validation for every file that enters the platform.
 * Step 5 uploads reuse this helper; seed assets are validated with it too.
 * The 4 MB limit keeps multipart requests under Vercel's serverless request
 * body limit (section 16 of the brief overrides the 10 MB figure in §14).
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export const UPLOAD_TYPES = {
  pdf: { mime: "application/pdf", extensions: ["pdf"] },
  png: { mime: "image/png", extensions: ["png"] },
  jpg: { mime: "image/jpeg", extensions: ["jpg", "jpeg"] },
  webp: { mime: "image/webp", extensions: ["webp"] },
  txt: { mime: "text/plain", extensions: ["txt"] },
} as const;

export type UploadKind = keyof typeof UPLOAD_TYPES;
export type UploadMime =
  | "application/pdf"
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "text/plain";

export type UploadValidationCode =
  | "EMPTY"
  | "TOO_LARGE"
  | "UNSUPPORTED_TYPE"
  | "MIME_MISMATCH"
  | "INVALID_SIGNATURE"
  | "INVALID_TEXT";

export class UploadValidationError extends Error {
  readonly code: UploadValidationCode;

  constructor(code: UploadValidationCode, message?: string) {
    super(message ?? code);
    this.name = "UploadValidationError";
    this.code = code;
  }
}

export type ValidatedUpload = {
  kind: UploadKind;
  mime: UploadMime;
  extension: string;
  size: number;
  originalName: string;
};

export type ValidateUploadInput = {
  data: Uint8Array;
  originalName: string;
  /** Browser-provided MIME type, when present. */
  declaredMime?: string | null;
};

const EXTENSION_TO_KIND: Record<string, UploadKind> = {
  pdf: "pdf",
  png: "png",
  jpg: "jpg",
  jpeg: "jpg",
  webp: "webp",
  txt: "txt",
};

const ACCEPTED_MIMES: Record<UploadKind, string[]> = {
  pdf: ["application/pdf"],
  png: ["image/png"],
  jpg: ["image/jpeg", "image/jpg"],
  webp: ["image/webp"],
  txt: ["text/plain"],
};

/** Value for an `<input type="file" accept="…">` element. */
export const UPLOAD_ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/png,image/jpeg,image/webp,text/plain";

export function fileExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function sanitizeOriginalName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim();
  const cleaned = base.slice(0, 200);
  return cleaned.length > 0 ? cleaned : "file";
}

export function normalizeDeclaredMime(mime?: string | null): string | null {
  if (!mime) return null;
  const normalized = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!normalized || normalized === "application/octet-stream") return null;
  return normalized;
}

function startsWith(data: Uint8Array, bytes: number[], offset = 0): boolean {
  if (data.length < offset + bytes.length) return false;
  for (let index = 0; index < bytes.length; index += 1) {
    if (data[offset + index] !== bytes[index]) return false;
  }
  return true;
}

function hasSignature(kind: Exclude<UploadKind, "txt">, data: Uint8Array): boolean {
  switch (kind) {
    case "pdf":
      return startsWith(data, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case "png":
      return startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg":
      return startsWith(data, [0xff, 0xd8, 0xff]);
    case "webp":
      return startsWith(data, [0x52, 0x49, 0x46, 0x46]) && startsWith(data, [0x57, 0x45, 0x42, 0x50], 8); // RIFF….WEBP
  }
}

const TEXT_CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/** Decodes a UTF-8 text file strictly; returns null for binary or invalid text. */
export function decodeTextFile(data: Uint8Array): string | null {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    if (TEXT_CONTROL_CHARS.test(text)) return null;
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  } catch {
    return null;
  }
}

export function validateUpload(input: ValidateUploadInput): ValidatedUpload {
  const { data, originalName } = input;

  if (data.byteLength === 0) throw new UploadValidationError("EMPTY", "File is empty");
  if (data.byteLength > MAX_UPLOAD_BYTES) {
    throw new UploadValidationError("TOO_LARGE", `File exceeds ${MAX_UPLOAD_BYTES} bytes`);
  }

  const extension = fileExtension(originalName);
  const kind = EXTENSION_TO_KIND[extension];
  if (!kind) throw new UploadValidationError("UNSUPPORTED_TYPE", "File type is not allowed");

  const expected = UPLOAD_TYPES[kind];
  const declared = normalizeDeclaredMime(input.declaredMime);
  if (declared && !ACCEPTED_MIMES[kind].includes(declared)) {
    throw new UploadValidationError("MIME_MISMATCH", "Declared type does not match the file extension");
  }

  if (kind === "txt") {
    if (decodeTextFile(data) === null) {
      throw new UploadValidationError("INVALID_TEXT", "Text file must be valid UTF-8 without binary content");
    }
  } else if (!hasSignature(kind, data)) {
    throw new UploadValidationError("INVALID_SIGNATURE", "File content does not match its type");
  }

  return {
    kind,
    mime: expected.mime,
    extension,
    size: data.byteLength,
    originalName: sanitizeOriginalName(originalName),
  };
}
