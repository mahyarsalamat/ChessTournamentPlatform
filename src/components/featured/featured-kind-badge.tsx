import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { FeaturedKindValue } from "@/modules/featured/rules";

const kindStyles: Record<FeaturedKindValue, string> = {
  FEATURED: "border-primary/25 bg-soft text-primary",
  PROMOTED: "border-transparent bg-highlight text-highlight-foreground",
  TOP_LEVEL: "border-transparent bg-primary text-primary-foreground",
};

/** Small label mapped from the featured item kind. */
export function FeaturedKindBadge({ kind, className }: { kind: FeaturedKindValue; className?: string }) {
  const t = useTranslations("tournaments");
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold",
        kindStyles[kind],
        className,
      )}
    >
      <Sparkles size={13} aria-hidden />
      {t(`featured.kinds.${kind}`)}
    </span>
  );
}
