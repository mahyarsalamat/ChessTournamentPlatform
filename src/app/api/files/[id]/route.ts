import { prisma } from "@/lib/db";
import {
  buildContentDisposition,
  CACHE_CONTROL_IMMUTABLE,
  INLINE_MIME_TYPES,
  safeFileMime,
} from "@/lib/files";
import { getStorageProvider } from "@/providers/storage";

export const dynamic = "force-dynamic";

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function notFoundResponse(): Response {
  return new Response("File not found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Serves stored tournament and organizer files by their opaque StoredFile id.
 * Only allow-listed MIME types are served; anything else is forced to download
 * as application/octet-stream. `?download=1` switches images and PDFs to an
 * attachment disposition.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/files/[id]">): Promise<Response> {
  const { id } = await params;
  if (!ID_PATTERN.test(id)) return notFoundResponse();

  const file = await prisma.storedFile.findUnique({
    where: { id },
    select: { mime: true, originalName: true, path: true },
  });
  if (!file) return notFoundResponse();

  const data = await getStorageProvider().get(file.path);
  if (!data) return notFoundResponse();

  const url = new URL(request.url);
  const wantsDownload = url.searchParams.get("download") === "1";
  const inlineAllowed = INLINE_MIME_TYPES.has(file.mime);
  const disposition = wantsDownload || !inlineAllowed ? "attachment" : "inline";

  const headers = new Headers({
    "Content-Type": safeFileMime(file.mime),
    "Content-Length": String(data.byteLength),
    "Content-Disposition": buildContentDisposition(disposition, file.originalName),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": CACHE_CONTROL_IMMUTABLE,
  });

  return new Response(Buffer.from(data), { status: 200, headers });
}
