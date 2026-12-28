import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { validateUpload, UploadValidationError } from "@/lib/uploads";
import { getStorageProvider } from "@/providers/storage";
import { assertAdmin, PanelError, type PanelActor } from "@/modules/panel/errors";
import { writeAuditInTx } from "@/modules/wallet/service";
import type { BlogPostInput } from "./schemas";

const ADMIN_PAGE_SIZE = 20;
const COVER_KINDS = new Set(["png", "jpg", "webp"]);

const adminSelect = {
  id: true,
  slug: true,
  titleFa: true,
  titleEn: true,
  excerpt: true,
  bodyFa: true,
  bodyEn: true,
  coverFileId: true,
  category: true,
  status: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BlogPostSelect;

export type AdminBlogPost = Prisma.BlogPostGetPayload<{ select: typeof adminSelect }>;

async function removeStoredObject(path: string | null | undefined): Promise<void> {
  if (!path) return;
  try {
    await getStorageProvider().delete(path);
  } catch {
    // The database row is already gone; an orphaned object must not fail the request.
  }
}

async function assertCoverFileExists(
  tx: Prisma.TransactionClient,
  coverFileId: string | null,
): Promise<void> {
  if (!coverFileId) return;
  const file = await tx.storedFile.findUnique({
    where: { id: coverFileId },
    select: { id: true, kind: true },
  });
  if (!file || file.kind !== "BLOG_COVER") {
    throw new PanelError("validation", [{ path: "coverFileId", code: "notFound" }]);
  }
}

export async function listAdminBlogPosts(actor: PanelActor, page = 1) {
  assertAdmin(actor);
  const total = await prisma.blogPost.count();
  const totalPages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, Math.trunc(page)), totalPages);
  const items =
    total === 0
      ? []
      : await prisma.blogPost.findMany({
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip: (safePage - 1) * ADMIN_PAGE_SIZE,
          take: ADMIN_PAGE_SIZE,
          select: adminSelect,
        });
  return { items, total, page: safePage, totalPages };
}

export async function getAdminBlogPost(actor: PanelActor, id: string): Promise<AdminBlogPost> {
  assertAdmin(actor);
  const post = await prisma.blogPost.findUnique({ where: { id }, select: adminSelect });
  if (!post) throw new PanelError("notFound");
  return post;
}

export async function uploadBlogCover(
  actor: PanelActor,
  input: { data: Uint8Array; originalName: string; declaredMime?: string | null },
) {
  assertAdmin(actor);
  const validated = validateUpload(input);
  if (!COVER_KINDS.has(validated.kind)) {
    throw new UploadValidationError("UNSUPPORTED_TYPE", "Blog cover must be a PNG, JPEG or WebP image");
  }
  const storage = getStorageProvider();
  const stored = await storage.put({
    data: input.data,
    extension: validated.extension,
    mime: validated.mime,
  });
  const path = stored.path || `${randomUUID()}.${validated.extension}`;
  const file = await prisma.storedFile.create({
    data: {
      kind: "BLOG_COVER",
      originalName: validated.originalName,
      mime: validated.mime,
      size: validated.size,
      path,
    },
    select: { id: true, originalName: true, mime: true, size: true },
  });
  return file;
}

export async function createBlogPost(actor: PanelActor, input: BlogPostInput) {
  assertAdmin(actor);
  const publishedAt = new Date(input.publishedAt);
  if (Number.isNaN(publishedAt.getTime())) {
    throw new PanelError("validation", [{ path: "publishedAt", code: "invalidDateTime" }]);
  }
  return prisma.$transaction(async (tx) => {
    const slugTaken = await tx.blogPost.findUnique({ where: { slug: input.slug }, select: { id: true } });
    if (slugTaken) throw new PanelError("slugTaken", [{ path: "slug", code: "slugTaken" }]);
    await assertCoverFileExists(tx, input.coverFileId);
    const post = await tx.blogPost.create({
      data: {
        slug: input.slug,
        titleFa: input.titleFa,
        titleEn: input.titleEn,
        excerpt: input.excerpt,
        bodyFa: input.bodyFa,
        bodyEn: input.bodyEn,
        coverFileId: input.coverFileId,
        category: input.category,
        status: input.status,
        publishedAt,
      },
      select: adminSelect,
    });
    await writeAuditInTx(tx, actor?.id ?? null, "BLOG_CREATED", "BlogPost", post.id, {
      slug: post.slug,
      status: post.status,
      category: post.category,
    });
    return post;
  });
}

export async function updateBlogPost(actor: PanelActor, id: string, input: BlogPostInput) {
  assertAdmin(actor);
  const publishedAt = new Date(input.publishedAt);
  if (Number.isNaN(publishedAt.getTime())) {
    throw new PanelError("validation", [{ path: "publishedAt", code: "invalidDateTime" }]);
  }
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.blogPost.findUnique({
      where: { id },
      select: { id: true, coverFileId: true, coverFile: { select: { path: true } } },
    });
    if (!existing) throw new PanelError("notFound");
    const slugTaken = await tx.blogPost.findFirst({
      where: { slug: input.slug, id: { not: id } },
      select: { id: true },
    });
    if (slugTaken) throw new PanelError("slugTaken", [{ path: "slug", code: "slugTaken" }]);
    if (input.coverFileId !== existing.coverFileId) {
      await assertCoverFileExists(tx, input.coverFileId);
    }
    const updated = await tx.blogPost.update({
      where: { id },
      data: {
        slug: input.slug,
        titleFa: input.titleFa,
        titleEn: input.titleEn,
        excerpt: input.excerpt,
        bodyFa: input.bodyFa,
        bodyEn: input.bodyEn,
        coverFileId: input.coverFileId,
        category: input.category,
        status: input.status,
        publishedAt,
      },
      select: adminSelect,
    });
    let oldCoverPath: string | null = null;
    if (existing.coverFileId && existing.coverFileId !== input.coverFileId) {
      oldCoverPath = existing.coverFile?.path ?? null;
      await tx.storedFile.delete({ where: { id: existing.coverFileId } });
    }
    await writeAuditInTx(tx, actor?.id ?? null, "BLOG_UPDATED", "BlogPost", id, {
      slug: updated.slug,
      status: updated.status,
      category: updated.category,
    });
    return { post: updated, oldCoverPath };
  });
  await removeStoredObject(result.oldCoverPath);
  return result.post;
}

export async function deleteBlogPost(actor: PanelActor, id: string) {
  assertAdmin(actor);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.blogPost.findUnique({
      where: { id },
      select: { id: true, slug: true, coverFileId: true, coverFile: { select: { path: true } } },
    });
    if (!existing) throw new PanelError("notFound");
    await tx.blogPost.delete({ where: { id } });
    let coverPath: string | null = null;
    if (existing.coverFileId) {
      coverPath = existing.coverFile?.path ?? null;
      await tx.storedFile.delete({ where: { id: existing.coverFileId } });
    }
    await writeAuditInTx(tx, actor?.id ?? null, "BLOG_DELETED", "BlogPost", id, { slug: existing.slug });
    return { coverPath };
  });
  await removeStoredObject(result.coverPath);
  return { id };
}
