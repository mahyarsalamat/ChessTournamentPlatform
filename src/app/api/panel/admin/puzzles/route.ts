import type { NextRequest } from "next/server";
import { apiError } from "@/lib/http";
import { decodeTextFile, fileExtension, UploadValidationError } from "@/lib/uploads";
import { MAX_PGN_UPLOAD_BYTES } from "@/modules/puzzles/pgn";
import { importPuzzlesFromPgn, listAdminPuzzles } from "@/modules/puzzles/service";
import { handlePanelError, ok, panelActor } from "../../_shared";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  try {
    const data = await listAdminPuzzles(auth.actor);
    return ok(data);
  } catch (error) {
    return handlePanelError(error);
  }
}

export async function POST(request: NextRequest) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) {
    return apiError(400, "validation", { issues: [{ path: ["file"], code: "required" }] });
  }

  try {
    const data = new Uint8Array(await file.arrayBuffer());
    if (data.byteLength === 0) throw new UploadValidationError("EMPTY");
    if (data.byteLength > MAX_PGN_UPLOAD_BYTES) throw new UploadValidationError("TOO_LARGE");
    if (fileExtension(file.name) !== "pgn") throw new UploadValidationError("UNSUPPORTED_TYPE");
    const text = decodeTextFile(data);
    if (text === null) throw new UploadValidationError("INVALID_TEXT");
    const report = await importPuzzlesFromPgn(auth.actor, text);
    return ok({ report }, 201);
  } catch (error) {
    return handlePanelError(error);
  }
}
