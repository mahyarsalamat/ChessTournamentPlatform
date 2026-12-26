import { Star } from "lucide-react";
import { useTranslations } from "next-intl";

/**
 * Reserved slot for the featured tournaments strip (Step 6). It is clearly
 * marked now so the list layout already accounts for the space.
 */
export function FeaturedSlot() {
  const t = useTranslations("tournaments");
  return (
    <aside
      aria-label={t("list.featuredSlot")}
      data-featured-slot="reserved"
      className="flex items-center gap-3 rounded-xl border border-dashed border-highlight bg-highlight/10 px-4 py-3 text-sm"
    >
      <Star size={18} className="shrink-0 text-highlight-foreground dark:text-highlight" aria-hidden />
      <span className="min-w-0 font-bold">{t("list.featuredSlot")}</span>
    </aside>
  );
}
