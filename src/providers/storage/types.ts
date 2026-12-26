export type StoragePutInput = {
  data: Uint8Array;
  /** Lowercase extension without the dot, for example `pdf`. */
  extension: string;
  mime: string;
};

/**
 * Replaceable file storage. Local disk in development, Vercel Blob in
 * production, selected through STORAGE_PROVIDER. `path` is an opaque storage
 * key: a random filename for local disk, the blob URL for Vercel Blob.
 */
export interface StorageProvider {
  readonly name: string;
  put(input: StoragePutInput): Promise<{ path: string }>;
  get(path: string): Promise<Uint8Array | null>;
  exists(path: string): Promise<boolean>;
  delete(path: string): Promise<void>;
}
