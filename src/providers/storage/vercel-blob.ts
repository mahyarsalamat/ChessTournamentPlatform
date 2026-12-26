import { randomBytes } from "node:crypto";
import type { StorageProvider, StoragePutInput } from "./types.ts";

type BlobAccess = "public" | "private";

type VercelBlobOptions = {
  token?: string;
  access?: string;
};

/**
 * Production storage on Vercel Blob. Uses the official `@vercel/blob` SDK so
 * both long-lived BLOB_READ_WRITE_TOKEN and Vercel OIDC credentials work.
 * `path` stores the blob URL returned by the SDK.
 */
export class VercelBlobStorageProvider implements StorageProvider {
  readonly name = "vercel-blob";
  private readonly token: string | undefined;
  private readonly access: BlobAccess;

  constructor(options: VercelBlobOptions = {}) {
    const token = (options.token ?? process.env.BLOB_READ_WRITE_TOKEN)?.trim();
    this.token = token ? token : undefined;
    const access = (options.access ?? process.env.BLOB_ACCESS)?.trim().toLowerCase();
    this.access = access === "private" ? "private" : "public";
  }

  private commandOptions(): { token?: string } {
    return this.token ? { token: this.token } : {};
  }

  async put(input: StoragePutInput): Promise<{ path: string }> {
    if (!/^[A-Za-z0-9]+$/.test(input.extension)) {
      throw new Error("Storage extension must be alphanumeric");
    }
    const { put } = await import("@vercel/blob");
    const pathname = `files/${randomBytes(16).toString("hex")}.${input.extension.toLowerCase()}`;
    const blob = await put(pathname, Buffer.from(input.data), {
      access: this.access,
      contentType: input.mime,
      cacheControlMaxAge: 31_536_000,
      ...this.commandOptions(),
    });
    return { path: blob.url };
  }

  async get(path: string): Promise<Uint8Array | null> {
    const { get } = await import("@vercel/blob");
    const result = await get(path, { access: this.access, ...this.commandOptions() });
    if (!result || result.statusCode !== 200) return null;
    const buffer = await new Response(result.stream).arrayBuffer();
    return new Uint8Array(buffer);
  }

  async exists(path: string): Promise<boolean> {
    return (await this.get(path)) !== null;
  }

  async delete(path: string): Promise<void> {
    const { del } = await import("@vercel/blob");
    await del(path, this.commandOptions());
  }
}
