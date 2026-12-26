import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { apiError } from "@/lib/http";
import { CSV_CONTENT_TYPE } from "@/modules/panel/csv";
import { exportMoneyReportCsv, parseMoneyFilters } from "@/modules/panel/admin";
import { handlePanelError } from "../../../_shared";
import type { Locale } from "@/lib/i18n/routing";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError(401, "unauthorized");
  const locale: Locale = request.nextUrl.searchParams.get("locale") === "en" ? "en" : "fa";
  const raw: Record<string, string | string[] | undefined> = {};
  for (const [key, value] of request.nextUrl.searchParams.entries()) raw[key] = value;
  try {
    const { csv, filename } = await exportMoneyReportCsv(user, parseMoneyFilters(raw), locale);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": CSV_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handlePanelError(error);
  }
}
