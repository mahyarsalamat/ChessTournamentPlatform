import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth/guards";

export default async function PanelIndexPage() {
  const locale = await getLocale();
  const user = await requireRole("ORGANIZER", `/${locale}/panel`);
  redirect(user.role === "ADMIN" ? `/${locale}/panel/admin` : `/${locale}/panel/organizer`);
}
