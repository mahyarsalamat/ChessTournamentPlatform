import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getClientIp } from "@/lib/http";
import { finalizePayment } from "@/lib/payments";
import { consumeRateLimit, prismaRateLimitStore } from "@/lib/rate-limit";

function hit(ip: string) {
  return consumeRateLimit(prismaRateLimitStore, `payments:callback:ip:${ip}`, { limit: 60, windowMs: 60_000 });
}

export async function GET(request: NextRequest) {
  const locale = request.cookies.get("NEXT_LOCALE")?.value === "en" ? "en" : "fa";
  const go = (path = "") => NextResponse.redirect(new URL(`/${locale}${path}`, request.url), {
    status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  try {
    const limit = await hit(getClientIp(request.headers));
    if (!limit.allowed) {
      return new NextResponse(null, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
    }
    const query = request.nextUrl.searchParams;
    const single = (key: string) => query.getAll(key).length === 1 ? query.get(key) : null;
    const id = single("pid");
    const authority = single("Authority");
    const status = single("Status");
    if (!id || !authority || (status !== "OK" && status !== "NOK")) return go();
    const payment = await prisma.payment.findUnique({ where: { id }, select: { authority: true } });
    if (payment?.authority !== authority) return go();
    await finalizePayment(id, authority, status);
    return go(`/pay/result/${encodeURIComponent(id)}`);
  } catch {
    return go();
  }
}
