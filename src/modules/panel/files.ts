import { prisma } from "@/lib/db";
import { validateUpload, type ValidatedUpload } from "@/lib/uploads";
import { getStorageProvider } from "@/providers/storage";
import { assertCanManageTournament, PanelError, type PanelActor } from "./errors";
import { randomUUID } from "node:crypto";

async function loadManagedTournament(actor: PanelActor, tournamentId: string) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, organizer: { select: { userId: true } } },
  });
  if (!tournament) throw new PanelError("notFound");
  assertCanManageTournament(actor, tournament.organizer.userId);
  return tournament;
}

export async function addTournamentFile(
  actor: PanelActor,
  tournamentId: string,
  role: "REGULATIONS" | "SCHEDULE" | "PRIZES" | "POSTER" | "OTHER",
  input: { data: Uint8Array; originalName: string; declaredMime?: string | null },
) {
  await loadManagedTournament(actor, tournamentId);
  const validated: ValidatedUpload = validateUpload(input);
  const storage = getStorageProvider();
  const path = `${randomUUID()}.${validated.extension}`;
  const stored = await storage.put({ data: input.data, extension: validated.extension, mime: validated.mime });
  const file = await prisma.storedFile.create({
    data: {
      kind: "TOURNAMENT_FILE",
      originalName: validated.originalName,
      mime: validated.mime,
      size: validated.size,
      path: stored.path || path,
    },
    select: { id: true, originalName: true, mime: true, size: true },
  });
  const link = await prisma.tournamentFile.create({
    data: { tournamentId, fileId: file.id, role },
    select: { id: true },
  });
  return { ...file, linkId: link.id, role };
}

export async function removeTournamentFile(actor: PanelActor, tournamentId: string, fileId: string) {
  await loadManagedTournament(actor, tournamentId);
  const link = await prisma.tournamentFile.findUnique({
    where: { tournamentId_fileId: { tournamentId, fileId } },
    select: { id: true, file: { select: { path: true } } },
  });
  if (!link) throw new PanelError("notFound");
  await prisma.tournamentFile.delete({ where: { id: link.id } });
  await prisma.storedFile.deleteMany({ where: { id: fileId } });
  try {
    await getStorageProvider().delete(link.file.path);
  } catch {
    // The database row is gone; an orphaned object must not fail the request.
  }
  return { id: fileId };
}

export async function uploadOrganizerLogo(
  actor: PanelActor,
  input: { data: Uint8Array; originalName: string; declaredMime?: string | null },
) {
  const validated = validateUpload(input);
  const storage = getStorageProvider();
  const stored = await storage.put({ data: input.data, extension: validated.extension, mime: validated.mime });
  const file = await prisma.storedFile.create({
    data: {
      kind: "ORGANIZER_LOGO",
      originalName: validated.originalName,
      mime: validated.mime,
      size: validated.size,
      path: stored.path,
    },
    select: { id: true, originalName: true },
  });
  return file;
}
