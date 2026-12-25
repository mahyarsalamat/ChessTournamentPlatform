import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const endpoint = "https://app.example/api/dev/zarinpal-test";
const request = () => new Request(`${endpoint}?secret=test-only`);

describe("temporary Step 1 ZarinPal probe", () => {
  const gateway = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", gateway.mockReset());
    vi.stubEnv("DEV_TEST_SECRET", "test-only");
    vi.stubEnv("APP_URL", "https://app.example/");
    vi.stubEnv("ZARINPAL_BASE_URL", "https://sandbox.zarinpal.com/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("requires a configured secret and a matching query before making a request", async () => {
    expect((await GET(new Request(endpoint))).status).toBe(401);
    expect((await GET(new Request(`${endpoint}?secret=wrong`))).status).toBe(401);
    vi.stubEnv("DEV_TEST_SECRET", "");
    expect((await GET(request())).status).toBe(401);
    expect(gateway).not.toHaveBeenCalled();
  });

  it("sends a fresh UUID per POST and only returns the sandbox diagnostics", async () => {
    const ids = new Set<string>();
    gateway.mockImplementation(async () => Response.json({ data: { code: 100, authority: "S123" } }));
    for (let i = 0; i < 2; i++) {
      const response = await GET(request());
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toEqual({ httpStatus: 200, code: 100, authorityStartsWithS: true });
      const [url, options] = gateway.mock.calls[i];
      expect(url).toBe("https://sandbox.zarinpal.com/pg/v4/payment/request.json");
      expect(options?.method).toBe("POST");
      const { merchant_id, ...payload } = JSON.parse(String(options?.body));
      expect(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(merchant_id)).toBe(true);
      ids.add(merchant_id);
      expect(payload).toEqual({
        amount: 10000, currency: "IRR", description: expect.any(String),
        callback_url: "https://app.example/api/payments/zarinpal/callback",
      });
    }
    expect(ids.size).toBe(2);
  });

  it("reports gateway errors and non-JSON blocks without exposing the body", async () => {
    gateway.mockResolvedValueOnce(Response.json({ data: [], errors: { code: -9, message: "private" } }, { status: 422 }))
      .mockResolvedValueOnce(new Response("blocked", { status: 403 }))
      .mockRejectedValueOnce(new Error("offline"));
    for (const [httpStatus, code] of [[422, -9], [403, null], [502, null]]) {
      const response = await GET(request());
      expect(await response.json()).toEqual({ httpStatus, code, authorityStartsWithS: false });
    }
  });
});
