import { prisma } from "../../lib/db.ts";
import { DEMO_ADMIN_USERNAME } from "../../lib/demo-accounts.ts";
import type { PanelActor } from "../panel/errors.ts";
import { assertDemoResetAllowed } from "./demo-reset-guard.ts";
import { getStorageProvider } from "../../providers/storage/index.ts";
import { runSeed } from "../../../prisma/seed.ts";

export { assertDemoResetAllowed, isDemoResetEnabled } from "./demo-reset-guard.ts";

export type DemoResetResult = {
  prunedFiles: number;
  tournaments: number;
  users: number;
};

async function pruneUnreferencedFiles(): Promise<number> {
  const [links, organizers, blogCovers, files] = await Promise.all([
    prisma.tournamentFile.findMany({ select: { fileId: true } }),
    prisma.organizer.findMany({ select: { logoFileId: true } }),
    prisma.blogPost.findMany({ select: { coverFileId: true } }),
    prisma.storedFile.findMany({ select: { id: true, path: true } }),
  ]);
  const referenced = new Set<string>([
    ...links.map((link) => link.fileId),
    ...organizers.flatMap((organizer) => (organizer.logoFileId ? [organizer.logoFileId] : [])),
    ...blogCovers.flatMap((post) => (post.coverFileId ? [post.coverFileId] : [])),
  ]);
  const stale = files.filter((file) => !referenced.has(file.id));
  if (stale.length === 0) return 0;

  const storage = getStorageProvider();
  for (const file of stale) {
    await prisma.storedFile.delete({ where: { id: file.id } });
    try {
      await storage.delete(file.path);
    } catch {
      // The row is gone; an orphaned object must not fail the reset.
    }
  }
  return stale.length;
}

/**
 * Clears all user-generated data, re-runs the seed, and removes uploaded
 * files that are no longer referenced. Provinces/cities are kept (the seed
 * upserts them). Sessions are deleted, so acting admins are signed out.
 */
export async function resetDemoDataCore(): Promise<DemoResetResult> {
  assertDemoResetAllowed(null);

  const pathsBefore = (await prisma.storedFile.findMany({ select: { path: true } })).map((file) => file.path);

  await prisma.ledgerEntry.deleteMany();
  await prisma.walletTransaction.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.registration.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.session.deleteMany();
  await prisma.rateLimitEvent.deleteMany();
  await prisma.featuredItem.deleteMany();
  await prisma.blogPost.deleteMany();
  await prisma.puzzleAttempt.deleteMany();
  await prisma.puzzle.deleteMany();
  await prisma.tournament.deleteMany();
  await prisma.wallet.deleteMany();
  await prisma.storedFile.deleteMany();
  await prisma.user.deleteMany();

  await runSeed();

  let prunedFiles = await pruneUnreferencedFiles();

  // Objects uploaded before the reset are orphaned once their rows are gone
  // and the seed has stored fresh copies under new names; remove them too.
  const referencedPaths = new Set(
    (await prisma.storedFile.findMany({ select: { path: true } })).map((file) => file.path),
  );
  const storage = getStorageProvider();
  for (const orphanPath of pathsBefore.filter((path) => !referencedPaths.has(path))) {
    try {
      await storage.delete(orphanPath);
      prunedFiles += 1;
    } catch {
      // Best effort: a missing object must not fail the reset.
    }
  }
  const [tournaments, users] = await Promise.all([
    prisma.tournament.count(),
    prisma.user.count(),
  ]);
  return { prunedFiles, tournaments, users };
}

/** Admin-facing reset: guards, reseeds, then records an audit entry as the reseeded admin. */
export async function resetDemoDataAsAdmin(actor: PanelActor): Promise<DemoResetResult> {
  assertDemoResetAllowed(actor);
  const result = await resetDemoDataCore();

  const adminUser = await prisma.user.findUnique({
    where: { username: DEMO_ADMIN_USERNAME },
    select: { id: true },
  });
  await prisma.auditLog.create({
    data: {
      actorId: adminUser?.id ?? null,
      action: "DEMO_RESET",
      entity: "Demo",
      entityId: "reset",
      meta: { prunedFiles: result.prunedFiles, tournaments: result.tournaments, users: result.users },
    },
  });
  return result;
}
