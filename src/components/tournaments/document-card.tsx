import { Download, ExternalLink, FileImage, FileText, FileType2 } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { Locale } from "@/lib/i18n/routing";
import { cn } from "@/lib/utils";
import { isImageMime, isPdfMime, isTextMime } from "@/modules/tournaments/files";
import { localizedText } from "@/modules/tournaments/localize";
import type { TournamentFileData } from "@/modules/tournaments/service";

type DocumentCardProps = {
  file: TournamentFileData;
  locale: Locale;
};

/**
 * One tournament document: PDFs render in a same-origin iframe with an open
 * fallback link, images inline, and text inside a readable block. Every card
 * keeps Open and Download actions. Regulations are visually prominent.
 */
export function DocumentCard({ file, locale }: DocumentCardProps) {
  const t = useTranslations("tournaments");
  const isRegulations = file.role === "REGULATIONS";
  const roleLabel = t(`detail.role.${file.role}`);
  const openHref = `/api/files/${file.id}`;
  const downloadHref = `/api/files/${file.id}?download=1`;
  const frameTitle = t("detail.documentFrameTitle", { name: localizedText(locale, roleLabel, file.originalName) });
  const isPrize = file.role === "PRIZES" || file.role === "REGULATIONS";

  const RoleIcon = isPdfMime(file.mime)
    ? FileText
    : isImageMime(file.mime)
      ? FileImage
      : FileType2;

  return (
    <article
      className={cn(
        "min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5",
        isRegulations && "border-primary/50 bg-soft/40 ring-1 ring-primary/10",
      )}
      data-file-role={file.role}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-bold">
            <RoleIcon size={18} aria-hidden className={cn("shrink-0 text-primary", isPrize && !isRegulations && "text-highlight-foreground dark:text-highlight")} />
            <span>{roleLabel}</span>
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground" dir="ltr" title={file.originalName}>
            {file.originalName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={openHref}
            target="_blank"
            rel="noopener noreferrer"
            className="action-outline min-h-11 px-3 text-xs"
          >
            <ExternalLink size={15} aria-hidden />
            {t("detail.documentOpen")}
          </a>
          <a href={downloadHref} download className="action-outline min-h-11 px-3 text-xs">
            <Download size={15} aria-hidden />
            {t("detail.documentDownload")}
          </a>
        </div>
      </header>

      <div className="mt-4">
        {isPdfMime(file.mime) ? (
          <iframe
            src={openHref}
            title={frameTitle}
            loading="lazy"
            className={cn(
              "w-full rounded-md border bg-white",
              isRegulations ? "h-[min(70vh,560px)]" : "h-80",
            )}
          />
        ) : isImageMime(file.mime) ? (
          <div className="overflow-hidden rounded-md border bg-background p-2">
            <Image
              src={openHref}
              alt={roleLabel}
              width={800}
              height={1000}
              sizes="(max-width: 768px) 90vw, 800px"
              unoptimized
              className="mx-auto h-auto max-h-[560px] w-auto max-w-full rounded object-contain"
            />
          </div>
        ) : isTextMime(file.mime) ? (
          file.text ? (
            <div
              dir="auto"
              className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words rounded-md border bg-background p-4 text-sm leading-7"
            >
              {file.text}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("detail.documentTextUnavailable")}</p>
          )
        ) : (
          <p className="text-sm text-muted-foreground">{t("detail.documentTextUnavailable")}</p>
        )}
      </div>
    </article>
  );
}
