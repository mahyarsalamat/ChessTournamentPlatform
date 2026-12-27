import { locale as routeLocale } from "next/root-params";
import { notFound } from "next/navigation";
import { getRequestConfig } from "next-intl/server";
import { z } from "zod";
import { routing } from "./routing";
import { TIME_ZONE } from "../dates";

const localeSchema = z.enum(routing.locales);
const namespaces = [
  "common", "nav", "home", "auth", "profile", "tournaments", "registration", "wallet", "panel", "errors",
  "organizers", "entry",
  "organizers",
  "demoGuide",
] as const;

export default getRequestConfig(async ({ locale: override }) => {
  const result = localeSchema.safeParse(override ?? await routeLocale());
  if (!result.success) notFound();

  const locale = result.data;
  const entries = await Promise.all(namespaces.map(async (name) => {
    const messages = await import(`../../messages/${locale}/${name}.json`);
    return [name, messages.default] as const;
  }));

  return { locale, timeZone: TIME_ZONE, messages: Object.fromEntries(entries) };
});
