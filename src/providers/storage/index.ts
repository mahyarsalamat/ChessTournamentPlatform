import { LocalStorageProvider } from "./local.ts";
import type { StorageProvider } from "./types.ts";
import { VercelBlobStorageProvider } from "./vercel-blob.ts";

export type { StorageProvider, StoragePutInput } from "./types.ts";
export { LocalStorageProvider } from "./local.ts";
export { VercelBlobStorageProvider } from "./vercel-blob.ts";

type StorageEnv = {
  STORAGE_PROVIDER?: string;
  UPLOAD_DIR?: string;
  BLOB_READ_WRITE_TOKEN?: string;
  BLOB_ACCESS?: string;
  [key: string]: string | undefined;
};

/**
 * Chooses the storage implementation from STORAGE_PROVIDER:
 * `local` (default) writes into the uploads folder, `vercel-blob` uses the
 * Vercel Blob store. Instantiated per call; neither implementation holds
 * request state.
 */
export function createStorageProvider(env: StorageEnv = process.env): StorageProvider {
  const choice = (env.STORAGE_PROVIDER ?? "local").trim().toLowerCase();
  if (choice === "" || choice === "local") {
    return new LocalStorageProvider(env.UPLOAD_DIR?.trim() || undefined);
  }
  if (choice === "vercel-blob" || choice === "vercel" || choice === "blob") {
    return new VercelBlobStorageProvider({
      token: env.BLOB_READ_WRITE_TOKEN,
      access: env.BLOB_ACCESS,
    });
  }
  throw new Error(`Unsupported STORAGE_PROVIDER "${env.STORAGE_PROVIDER}". Use "local" or "vercel-blob".`);
}

export function getStorageProvider(): StorageProvider {
  return createStorageProvider(process.env);
}
