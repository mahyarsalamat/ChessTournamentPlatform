import type { Locale } from "@/lib/i18n/routing";
import { serializeTournamentListQuery, type TournamentListQuery } from "./schemas";

/**
 * Fully localized absolute path for list links. The list page uses plain
 * `next/link` anchors so repeated `tc` query parameters survive untouched.
 */
export function localizedTournamentListHref(
  locale: Locale,
  query: TournamentListQuery,
  overrides: Partial<TournamentListQuery> = {},
): string {
  const search = serializeTournamentListQuery({ ...query, ...overrides }).toString();
  return `/${locale}/tournaments${search ? `?${search}` : ""}`;
}
