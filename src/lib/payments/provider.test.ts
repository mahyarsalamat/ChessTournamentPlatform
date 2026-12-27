import { afterEach, describe, expect, it, vi } from "vitest";
import { FakeProvider, ZarinpalProvider, tomanToRial } from "./provider";

afterEach(() => vi.restoreAllMocks());

describe("payment providers", () => {
  it("converts Toman to Rial only at the gateway boundary", () => {
    expect(tomanToRial(125_000)).toBe(1_250_000);
  });

  it("creates a fake authority and rejects unapproved verification", async () => {
    const provider = new FakeProvider();
    const payment = await provider.createPayment({ amountToman: 100_000, description: "test", callbackUrl: "http://localhost/callback" });
    expect(payment.authority).toMatch(/^FAKE-[0-9a-f-]+$/);
    expect((await provider.verifyPayment({ authority: payment.authority, amountToman: 100_000 })).ok).toBe(false);
  });

  it("accepts fake verification only when explicitly approved", async () => {
    const result = await new FakeProvider(true).verifyPayment({ authority: "FAKE-test", amountToman: 100_000 });
    expect(result.ok).toBe(true);
    expect(result.refId).toMatch(/^FAKE-/);
  });

  it("sends Rial and handles ZarinPal success code 100", async () => {
    process.env.ZARINPAL_BASE_URL = "https://sandbox.zarinpal.com";
    process.env.ZARINPAL_MERCHANT_ID = "merchant-test";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: { code: 100, authority: "A-1", ref_id: 42 } }), { status: 200 }));
    const result = await new ZarinpalProvider().createPayment({ amountToman: 50_000, description: "test", callbackUrl: "https://example.test/callback" });
    expect(result.authority).toBe("A-1");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ amount: 500_000, merchant_id: "merchant-test" });
  });

  it("maps ZarinPal code 101 to an already-verified success", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: { code: 101, ref_id: 7 } }), { status: 200 }));
    await expect(new ZarinpalProvider().verifyPayment({ authority: "A-1", amountToman: 50_000 })).resolves.toMatchObject({ ok: true, alreadyVerified: true, refId: "7" });
  });

  it("hides transport errors behind a stable provider code", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("merchant secret leaked"));
    await expect(new ZarinpalProvider().verifyPayment({ authority: "A-1", amountToman: 50_000 })).resolves.toMatchObject({ ok: false, code: "NETWORK_ERROR" });
  });
});
