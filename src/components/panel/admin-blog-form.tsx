"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ImagePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { FieldError } from "@/components/profile/field-error";
import { useToast } from "@/components/toast";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { tehranDateTimeInputToIso } from "@/lib/tehran-time";
import { renderMarkdown } from "@/modules/blog/markdown";
import {
  BLOG_CATEGORIES,
  BLOG_STATUSES,
  blogPostInputSchema,
  type BlogCategoryValue,
  type BlogStatusValue,
} from "@/modules/blog/schemas";
import { ConfirmButton } from "./confirm-button";
import { panelFetch, panelJsonInit, type PanelApiIssue } from "./panel-api";

export type AdminBlogFormValues = {
  slug: string;
  titleFa: string;
  titleEn: string;
  excerpt: string;
  bodyFa: string;
  bodyEn: string;
  category: BlogCategoryValue;
  status: BlogStatusValue;
  /** HTML `datetime-local` value in Tehran wall-clock time. */
  publishedAt: string;
};

export type AdminBlogCover = { id: string; originalName: string | null };

type AdminBlogFormProps = {
  mode: "create" | "edit";
  postId: string | null;
  initial: AdminBlogFormValues;
  initialCover: AdminBlogCover | null;
  locale: Locale;
};

const COVER_ACCEPT = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";

const KNOWN_ERROR_CODES = new Set([
  "unauthorized",
  "forbidden",
  "notFound",
  "validation",
  "required",
  "invalidDateTime",
  "invalidSlug",
  "slugTaken",
  "EMPTY",
  "TOO_LARGE",
  "UNSUPPORTED_TYPE",
  "MIME_MISMATCH",
  "INVALID_SIGNATURE",
]);

export function AdminBlogForm({ mode, postId, initial, initialCover, locale }: AdminBlogFormProps) {
  const t = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<AdminBlogFormValues>(initial);
  const [cover, setCover] = useState<AdminBlogCover | null>(initialCover);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | null>(null);
  const [uploading, setUploading] = useState(false);

  function errorText(code: string | undefined): string {
    if (code && KNOWN_ERROR_CODES.has(code)) return t(`errors.${code}` as "errors.validation");
    return t("errors.validation");
  }

  function update<K extends keyof AdminBlogFormValues>(key: K, value: AdminBlogFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setIssues((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function applyIssues(list: PanelApiIssue[] | undefined, fallback: string) {
    if (list && list.length > 0) {
      const next: Record<string, string> = {};
      for (const issue of list) {
        const head = issue.path[0];
        if (head) next[head] = errorText(issue.code);
      }
      setIssues(next);
      toast({ tone: "error", title: errorText(fallback) });
      return;
    }
    toast({ tone: "error", title: errorText(fallback) });
  }

  async function submit() {
    const publishedAtIso = tehranDateTimeInputToIso(values.publishedAt);
    if (!publishedAtIso) {
      setIssues({ publishedAt: errorText("invalidDateTime") });
      toast({ tone: "error", title: t("errors.validation") });
      return;
    }
    const payload = {
      slug: values.slug,
      titleFa: values.titleFa,
      titleEn: values.titleEn.trim() ? values.titleEn : null,
      excerpt: values.excerpt,
      bodyFa: values.bodyFa,
      bodyEn: values.bodyEn.trim() ? values.bodyEn : null,
      coverFileId: cover?.id ?? null,
      category: values.category,
      status: values.status,
      publishedAt: publishedAtIso,
    };
    const parsed = blogPostInputSchema.safeParse(payload);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const head = String(issue.path[0] ?? "");
        if (head) next[head] = errorText(issue.message);
      }
      setIssues(next);
      toast({ tone: "error", title: t("errors.validation") });
      return;
    }

    setBusy("save");
    const result = postId
      ? await panelFetch(`/api/panel/admin/blog/${postId}`, panelJsonInit("PATCH", parsed.data))
      : await panelFetch("/api/panel/admin/blog", panelJsonInit("POST", parsed.data));
    setBusy(null);
    if (!result.ok) {
      applyIssues(result.issues, result.error ?? "validation");
      return;
    }
    toast({ tone: "success", title: t("saved") });
    if (!postId) {
      const created = result.body.post as { id?: string } | undefined;
      if (created?.id) {
        router.push(`/${locale}/panel/admin/blog/${created.id}`);
        router.refresh();
        return;
      }
    }
    router.refresh();
  }

  async function uploadCover(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const body = new FormData();
    body.append("file", file);
    const result = await panelFetch("/api/panel/admin/blog/upload", { method: "POST", body });
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!result.ok) {
      const code = result.issues?.[0]?.code ?? result.error ?? "validation";
      toast({ tone: "error", title: errorText(code) });
      return;
    }
    const uploaded = result.body.file as { id: string; originalName: string };
    setCover({ id: uploaded.id, originalName: uploaded.originalName });
    toast({ tone: "success", title: t("saved") });
  }

  async function removePost() {
    if (!postId) return;
    const result = await panelFetch(`/api/panel/admin/blog/${postId}`, { method: "DELETE" });
    if (!result.ok) {
      applyIssues(result.issues, result.error ?? "validation");
      return;
    }
    toast({ tone: "success", title: t("saved") });
    router.push(`/${locale}/panel/admin/blog`);
    router.refresh();
  }

  const previewFa = renderMarkdown(values.bodyFa);
  const previewEn = renderMarkdown(values.bodyEn);

  return (
    <form
      className="min-w-0 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      noValidate
    >
      <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="blog-slug" className="field-label">
              {t("blogAdmin.slug")}
            </label>
            <input
              id="blog-slug"
              dir="ltr"
              className="field"
              value={values.slug}
              onChange={(event) => update("slug", event.target.value)}
              aria-invalid={issues.slug ? "true" : undefined}
              aria-describedby="blog-slug-hint"
              autoComplete="off"
            />
            <p id="blog-slug-hint" className="mt-1 text-xs text-muted-foreground">
              {t("blogAdmin.slugHint")}
            </p>
            <FieldError id="blog-slug-error" message={issues.slug} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="blog-category" className="field-label">
                {t("blogAdmin.category")}
              </label>
              <select
                id="blog-category"
                className="field"
                value={values.category}
                onChange={(event) => update("category", event.target.value as BlogCategoryValue)}
              >
                {BLOG_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {t(`blogAdmin.categories.${category}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="blog-status" className="field-label">
                {t("blogAdmin.status")}
              </label>
              <select
                id="blog-status"
                className="field"
                value={values.status}
                onChange={(event) => update("status", event.target.value as BlogStatusValue)}
              >
                {BLOG_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(`blogAdmin.statuses.${status}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="blog-title-fa" className="field-label">
              {t("blogAdmin.titleFa")}
            </label>
            <input
              id="blog-title-fa"
              dir="rtl"
              className="field"
              value={values.titleFa}
              onChange={(event) => update("titleFa", event.target.value)}
              aria-invalid={issues.titleFa ? "true" : undefined}
              aria-describedby={issues.titleFa ? "blog-title-fa-error" : undefined}
            />
            <FieldError id="blog-title-fa-error" message={issues.titleFa} />
          </div>
          <div>
            <label htmlFor="blog-title-en" className="field-label">
              {t("blogAdmin.titleEn")}
            </label>
            <input
              id="blog-title-en"
              dir="ltr"
              className="field"
              value={values.titleEn}
              onChange={(event) => update("titleEn", event.target.value)}
              aria-invalid={issues.titleEn ? "true" : undefined}
              aria-describedby={issues.titleEn ? "blog-title-en-error" : undefined}
            />
            <FieldError id="blog-title-en-error" message={issues.titleEn} />
          </div>
        </div>

        <div>
          <label htmlFor="blog-excerpt" className="field-label">
            {t("blogAdmin.excerpt")}
          </label>
          <textarea
            id="blog-excerpt"
            className="field min-h-20"
            rows={3}
            value={values.excerpt}
            onChange={(event) => update("excerpt", event.target.value)}
            aria-invalid={issues.excerpt ? "true" : undefined}
            aria-describedby="blog-excerpt-hint"
          />
          <p id="blog-excerpt-hint" className="mt-1 text-xs text-muted-foreground">
            {t("blogAdmin.excerptHint")}
          </p>
          <FieldError id="blog-excerpt-error" message={issues.excerpt} />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <label htmlFor="blog-body-fa" className="field-label">
              {t("blogAdmin.bodyFa")}
            </label>
            <textarea
              id="blog-body-fa"
              dir="rtl"
              className="field min-h-64 font-mono text-sm leading-7"
              rows={12}
              value={values.bodyFa}
              onChange={(event) => update("bodyFa", event.target.value)}
              aria-invalid={issues.bodyFa ? "true" : undefined}
              aria-describedby="blog-body-fa-hint"
            />
            <p id="blog-body-fa-hint" className="mt-1 text-xs text-muted-foreground">
              {t("blogAdmin.markdownHint")}
            </p>
            <FieldError id="blog-body-fa-error" message={issues.bodyFa} />
          </div>
          <div>
            <label htmlFor="blog-body-en" className="field-label">
              {t("blogAdmin.bodyEn")}
            </label>
            <textarea
              id="blog-body-en"
              dir="ltr"
              className="field min-h-64 font-mono text-sm leading-7"
              rows={12}
              value={values.bodyEn}
              onChange={(event) => update("bodyEn", event.target.value)}
              aria-invalid={issues.bodyEn ? "true" : undefined}
              aria-describedby={issues.bodyEn ? "blog-body-en-error" : undefined}
            />
            <FieldError id="blog-body-en-error" message={issues.bodyEn} />
          </div>
        </div>

        <div>
          <label htmlFor="blog-published-at" className="field-label">
            {t("blogAdmin.publishedAt")}
          </label>
          <input
            id="blog-published-at"
            type="datetime-local"
            dir="ltr"
            className="field max-w-xs"
            value={values.publishedAt}
            onChange={(event) => update("publishedAt", event.target.value)}
            aria-invalid={issues.publishedAt ? "true" : undefined}
            aria-describedby="blog-published-at-hint"
          />
          <p id="blog-published-at-hint" className="mt-1 text-xs text-muted-foreground">
            {t("blogAdmin.publishedAtHint")}
          </p>
          <FieldError id="blog-published-at-error" message={issues.publishedAt} />
        </div>
      </section>

      <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5" aria-labelledby="blog-preview-title">
        <h2 id="blog-preview-title" className="text-base font-bold">
          {t("blogAdmin.preview")}
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 rounded-lg border bg-background p-4">
            <p className="mb-3 text-xs font-bold text-muted-foreground">{t("blogAdmin.bodyFa")}</p>
            {values.bodyFa.trim() ? (
              <div
                className="blog-prose text-sm"
                dir="rtl"
                lang="fa"
                dangerouslySetInnerHTML={{ __html: previewFa }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t("blogAdmin.previewEmpty")}</p>
            )}
          </div>
          <div className="min-w-0 rounded-lg border bg-background p-4">
            <p className="mb-3 text-xs font-bold text-muted-foreground">{t("blogAdmin.bodyEn")}</p>
            {values.bodyEn.trim() ? (
              <div
                className="blog-prose text-sm"
                dir="ltr"
                lang="en"
                dangerouslySetInnerHTML={{ __html: previewEn }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t("blogAdmin.previewEmpty")}</p>
            )}
          </div>
        </div>
      </section>

      <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5" aria-labelledby="blog-cover-title">
        <h2 id="blog-cover-title" className="text-base font-bold">
          {t("blogAdmin.cover")}
        </h2>
        <p className="text-xs text-muted-foreground">{t("blogAdmin.coverHint")}</p>
        <div className="flex flex-wrap items-start gap-4">
          {cover ? (
            <div className="min-w-0 space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- uploaded covers are streamed from the file route */}
              <img
                src={`/api/files/${cover.id}`}
                alt={t("blogAdmin.cover")}
                className="h-36 w-56 rounded-lg border object-cover"
              />
              {cover.originalName && (
                <p className="max-w-56 truncate text-xs text-muted-foreground" title={cover.originalName}>
                  {cover.originalName}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("blogAdmin.noCover")}</p>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              id="blog-cover-file"
              type="file"
              accept={COVER_ACCEPT}
              className="sr-only"
              onChange={(event) => void uploadCover(event.target.files?.[0])}
            />
            <label
              htmlFor="blog-cover-file"
              className="action-outline min-h-11 cursor-pointer px-4"
              aria-disabled={uploading}
            >
              <ImagePlus size={17} aria-hidden />
              {uploading ? t("blogAdmin.uploading") : t("blogAdmin.uploadCover")}
            </label>
            {cover && (
              <button
                type="button"
                className="action-outline min-h-11 px-3 text-red-700 dark:text-red-400"
                onClick={() => {
                  setCover(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                {t("blogAdmin.removeCover")}
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="action min-h-11 px-5" disabled={busy !== null || uploading}>
          {busy === "save"
            ? mode === "create"
              ? t("blogAdmin.creating")
              : t("saving")
            : mode === "create"
              ? t("blogAdmin.create")
              : t("save")}
        </button>
        <Link href="/panel/admin/blog" className="action-outline min-h-11 px-4">
          <ArrowLeft size={17} className="rtl:-scale-x-100" aria-hidden />
          {t("blogAdmin.back")}
        </Link>
        {mode === "edit" && postId && (
          <ConfirmButton
            label={t("blogAdmin.delete")}
            message={t("blogAdmin.deleteConfirm")}
            className="min-h-11 px-4 text-red-700 dark:text-red-400"
            onConfirm={removePost}
          />
        )}
      </div>
    </form>
  );
}
