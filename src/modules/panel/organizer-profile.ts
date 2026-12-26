import { prisma } from "@/lib/db";
import { assertPanelAccess, PanelError, type PanelActor } from "./errors";
import type { OrganizerProfileInput } from "./schemas";
import { slugifyTitle } from "./schemas";

export async function getMyOrganizerProfile(actor: PanelActor) {
  assertPanelAccess(actor);
  const organizer = await prisma.organizer.findUnique({
    where: { userId: actor?.id },
    select: {
      id: true,
      slug: true,
      nameFa: true,
      nameEn: true,
      bio: true,
      contactPhone: true,
      contactTelegram: true,
      logoFileId: true,
      logoFile: { select: { id: true, originalName: true } },
    },
  });
  if (organizer) return organizer;
  if (actor?.role !== "ADMIN") throw new PanelError("organizerNotFound");
  return null;
}

export async function updateMyOrganizerProfile(actor: PanelActor, input: OrganizerProfileInput) {
  assertPanelAccess(actor);
  return prisma.$transaction(async (tx) => {
    let organizer = await tx.organizer.findUnique({
      where: { userId: actor?.id },
      select: { id: true },
    });
    if (!organizer) {
      if (actor?.role !== "ADMIN") throw new PanelError("organizerNotFound");
      const base = slugifyTitle(actor.username ?? "organizer") || "organizer";
      let slug = base;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const existing = await tx.organizer.findUnique({ where: { slug }, select: { id: true } });
        if (!existing) break;
        slug = `${base}-${attempt + 2}`;
      }
      organizer = await tx.organizer.create({
        data: { userId: actor.id, slug, nameFa: input.nameFa },
        select: { id: true },
      });
    }
    return tx.organizer.update({
      where: { id: organizer.id },
      data: {
        nameFa: input.nameFa,
        nameEn: input.nameEn,
        bio: input.bio,
        contactPhone: input.contactPhone,
        contactTelegram: input.contactTelegram,
      },
      select: {
        id: true,
        slug: true,
        nameFa: true,
        nameEn: true,
        bio: true,
        contactPhone: true,
        contactTelegram: true,
        logoFileId: true,
      },
    });
  });
}

export async function setOrganizerLogoFile(actor: PanelActor, fileId: string) {
  assertPanelAccess(actor);
  const organizer = await prisma.organizer.findUnique({
    where: { userId: actor?.id },
    select: { id: true },
  });
  if (!organizer) throw new PanelError("organizerNotFound");
  await prisma.organizer.update({ where: { id: organizer.id }, data: { logoFileId: fileId } });
  return organizer;
}
