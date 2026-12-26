import type { ReactNode } from "react";
import { ForbiddenError, requireRole } from "@/lib/auth/guards";
import { PanelNav } from "@/components/panel/panel-nav";
import { PanelDenied } from "@/components/panel/panel-states";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  let role: "ORGANIZER" | "ADMIN" = "ORGANIZER";
  try {
    const user = await requireRole("ORGANIZER", "/panel");
    role = user.role === "ADMIN" ? "ADMIN" : "ORGANIZER";
  } catch (error) {
    if (!(error instanceof ForbiddenError)) throw error;
    return <PanelDenied />;
  }

  return (
    <div className="grid w-full min-w-0 gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
      <PanelNav role={role} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
