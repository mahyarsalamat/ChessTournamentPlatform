import { randomUUID } from "node:crypto";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({ secret: z.string().min(1) });

const gatewayResponseSchema = z.object({
  data: z.object({ code: z.int(), authority: z.string().optional() }).optional().catch(undefined),
  errors: z.object({ code: z.int() }).optional().catch(undefined),
});

type TestResult = {
  httpStatus: number;
  code: number | null;
  authorityStartsWithS: boolean;
};

function resultResponse(httpStatus: number, code: number | null = null, authorityStartsWithS = false) {
  const result: TestResult = { httpStatus, code, authorityStartsWithS };
  return Response.json(result, {
    // A gateway response with no body still needs a JSON diagnostic here.
    status: [204, 205, 304].includes(httpStatus) ? 502 : httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Temporary Step 1 connectivity probe. Step 7 removes this route. */
export async function GET(request: Request) {
  const query = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const configuredSecret = process.env.DEV_TEST_SECRET;

  if (!query.success || !configuredSecret || query.data.secret !== configuredSecret) {
    return resultResponse(401);
  }

  const appUrl = process.env.APP_URL;
  const baseUrl = process.env.ZARINPAL_BASE_URL;

  if (!appUrl || !baseUrl) {
    return resultResponse(503);
  }

  const callbackUrl = `${appUrl.replace(/\/+$/, "")}/api/payments/zarinpal/callback`;
  const requestUrl = `${baseUrl.replace(/\/+$/, "")}/pg/v4/payment/request.json`;

  try {
    const gatewayResponse = await fetch(requestUrl, {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant_id: randomUUID(),
        amount: 10000,
        currency: "IRR",
        description: "Chess Arena temporary Vercel sandbox connectivity test",
        callback_url: callbackUrl,
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const body: unknown = await gatewayResponse.json().catch(() => null);
    const parsed = gatewayResponseSchema.safeParse(body);
    if (!parsed.success) return resultResponse(gatewayResponse.status);

    const { data, errors } = parsed.data;
    return resultResponse(
      gatewayResponse.status,
      data?.code ?? errors?.code ?? null,
      data?.authority?.startsWith("S"),
    );
  } catch {
    return resultResponse(502);
  }
}
