import { randomBytes } from "node:crypto";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageProvider, StoragePutInput } from "./types.ts";

const SAFE_KEY = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function defaultUploadRoot(): string {
  // UPLOAD_DIR is resolved at runtime on the server; do not trace the whole project for it.
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR?.trim() || path.join(process.cwd(), "uploads"));
}

/**
 * Local-disk storage used in development and tests. Files are written to the
 * uploads folder under random names so the original filename is never used as
 * a path.
 */
export class LocalStorageProvider implements StorageProvider {
  readonly name = "local";
  private readonly root: string;

  constructor(root: string = defaultUploadRoot()) {
    this.root = path.resolve(/*turbopackIgnore: true*/ root);
  }

  private resolveKey(key: string): string | null {
    if (!SAFE_KEY.test(key) || key.includes("..")) return null;
    const resolved = path.resolve(/*turbopackIgnore: true*/ this.root, key);
    const prefix = this.root.endsWith(path.sep) ? this.root : `${this.root}${path.sep}`;
    return resolved.startsWith(prefix) ? resolved : null;
  }

  async put(input: StoragePutInput): Promise<{ path: string }> {
    if (!/^[A-Za-z0-9]+$/.test(input.extension)) {
      throw new Error("Storage extension must be alphanumeric");
    }
    const filename = `${randomBytes(16).toString("hex")}.${input.extension.toLowerCase()}`;
    await mkdir(this.root, { recursive: true });
    await writeFile(path.join(/*turbopackIgnore: true*/ this.root, filename), input.data);
    return { path: filename };
  }

  async get(key: string): Promise<Uint8Array | null> {
    const resolved = this.resolveKey(key);
    if (!resolved) return null;
    try {
      const data = await readFile(resolved);
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    } catch (error) {
      if (isMissingFile(error)) return null;
      throw error;
    }
  }

  async exists(key: string): Promise<boolean> {
    const resolved = this.resolveKey(key);
    if (!resolved) return false;
    try {
      await access(resolved);
      return true;
    } catch (error) {
      if (isMissingFile(error)) return false;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    const resolved = this.resolveKey(key);
    if (!resolved) return;
    await rm(resolved, { force: true });
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}
