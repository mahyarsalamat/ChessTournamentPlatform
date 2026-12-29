import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { PanelDenied, PanelNotFound } from "@/components/panel/panel-states";
import { PuzzleWidget } from "@/components/puzzle/puzzle-widget";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { Link } from "@/lib/i18n/navigation";
import { getAdminPuzzlePreview } from "@/modules/puzzles/service";
import { readPuzzleVisitorId } from "@/modules/puzzles/visitor";
import { PanelError } from "@/modules/panel/errors";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("panel");
  return { title: t("puzzles.previewTitle") };
}

export default async function AdminPuzzlePreviewPage({ params }: PageProps) {
  const locale = await getLocale();
  let user;
  try {
    user = await requireRole("ADMIN", `/${locale}/panel/admin/puzzles`);
  } catch (error) {
    if (error instanceof ForbiddenError) return <PanelDenied />;
    throw error;
  }
  const t = await getTranslations("panel");
  const { id } = await params;
  const visitorId = await readPuzzleVisitorId();

  let puzzle;
  try {
    puzzle = await getAdminPuzzlePreview(user, id, visitorId);
  } catch (error) {
    if (error instanceof PanelError) return <PanelDenied />;
    throw error;
  }
  if (!puzzle) return <PanelNotFound />;

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/panel/admin/puzzles"
            className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-bold text-primary hover:underline"
          >
            <ArrowLeft size={17} className="rtl:-scale-x-100" aria-hidden />
            {t("puzzles.backToList")}
          </Link>
          <h1 className="mt-2 text-2xl font-bold">{t("puzzles.previewTitle")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {puzzle.title?.trim() || t("puzzles.untitled")}
          </p>
        </div>
      </div>
      <PuzzleWidget
        key={`preview-${puzzle.id}-${puzzle.activeFrom}-${puzzle.fen}-${puzzle.solved ? "solved" : "open"}`}
        puzzle={puzzle}
        preview
      />
    </div>
  );
}
