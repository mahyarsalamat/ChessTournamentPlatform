import type { NextRequest } from "next/server";
import { refundRegistrationToWallet } from "@/modules/wallet/service";
import { handlePanelError, ok, panelActor } from "../../../../_shared";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: RouteContext<"/api/panel/admin/registrations/[id]/refund">) {
  const auth = await panelActor(request);
  if ("error" in auth) return auth.error;
  const { id } = await params;
  try {
    const result = await refundRegistrationToWallet(auth.actor, id);
    return ok({ refund: result });
  } catch (error) {
    return handlePanelError(error);
  }
}
