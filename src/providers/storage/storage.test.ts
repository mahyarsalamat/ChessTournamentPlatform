import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createStorageProvider, LocalStorageProvider } from "./index";

const tempDirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "chess-storage-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("storage provider", () => {
  it("stores local files under random names and reads them back", async () => {
    const root = await tempDir();
    const storage = new LocalStorageProvider(root);
    const bytes = new TextEncoder().encode("%PDF-1.7 sample");
    const stored = await storage.put({ data: bytes, extension: "pdf", mime: "application/pdf" });

    expect(stored.path).toMatch(/^[0-9a-f]{32}\.pdf$/);
    expect(await storage.exists(stored.path)).toBe(true);
    expect(await storage.get(stored.path)).toEqual(bytes);

    await storage.delete(stored.path);
    expect(await storage.exists(stored.path)).toBe(false);
    expect(await storage.get(stored.path)).toBeNull();
  });

  it("rejects path traversal and unsafe keys", async () => {
    const root = await tempDir();
    const storage = new LocalStorageProvider(root);
    expect(await storage.get("../secret.txt")).toBeNull();
    expect(await storage.exists("..\\secret.txt")).toBe(false);
    expect(await storage.get("nested/file.pdf")).toBeNull();
    await expect(storage.put({ data: new Uint8Array([1]), extension: "../pdf", mime: "x" })).rejects.toThrow();
  });

  it("selects the implementation from STORAGE_PROVIDER", async () => {
    const root = await tempDir();
    expect(createStorageProvider({ STORAGE_PROVIDER: "local", UPLOAD_DIR: root }).name).toBe("local");
    expect(createStorageProvider({ STORAGE_PROVIDER: "", UPLOAD_DIR: root }).name).toBe("local");
    expect(createStorageProvider({ STORAGE_PROVIDER: "vercel-blob", BLOB_READ_WRITE_TOKEN: "token" }).name).toBe(
      "vercel-blob",
    );
    expect(() => createStorageProvider({ STORAGE_PROVIDER: "ftp" })).toThrow(/Unsupported STORAGE_PROVIDER/);
  });

  it("writes files into the configured upload folder", async () => {
    const root = await tempDir();
    const storage = createStorageProvider({ STORAGE_PROVIDER: "local", UPLOAD_DIR: root });
    const stored = await storage.put({ data: new Uint8Array([0x25, 0x50]), extension: "PNG", mime: "image/png" });
    expect(stored.path.endsWith(".png")).toBe(true);
    expect(await storage.exists(stored.path)).toBe(true);
  });
});
