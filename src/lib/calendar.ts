import { cookies } from "next/headers";
import { resolveCalendar } from "./dates";
import type { Locale } from "./i18n/routing";

export async function getCalendar(locale: Locale) {
  return resolveCalendar(locale, (await cookies()).get("cal")?.value);
}
