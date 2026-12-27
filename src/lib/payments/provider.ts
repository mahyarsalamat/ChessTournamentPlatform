export type CreatePaymentInput = { amountToman: number; description: string; callbackUrl: string };
export type CreatePaymentResult = { authority: string; redirectUrl: string };
export type VerifyPaymentResult = {
  ok: boolean;
  alreadyVerified: boolean;
  refId?: string;
  cardPanMasked?: string;
  code: string | number;
};

export interface PaymentProvider {
  readonly isSandbox: boolean;
  createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  verifyPayment(input: { authority: string; amountToman: number }): Promise<VerifyPaymentResult>;
}

export const tomanToRial = (amountToman: number) => amountToman * 10;

const baseUrl = () => (process.env.ZARINPAL_BASE_URL || "https://sandbox.zarinpal.com").replace(/\/$/, "");
const merchantId = () => process.env.ZARINPAL_MERCHANT_ID || "";
const networkFailure = (code: VerifyPaymentResult["code"]): VerifyPaymentResult => ({ ok: false, alreadyVerified: false, code });

async function postJson(path: string, body: unknown): Promise<{ data?: Record<string, unknown>; errors?: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`${baseUrl()}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body), signal: controller.signal,
    });
    const json: unknown = await response.json();
    if (!json || typeof json !== "object") throw new Error("invalid response");
    return json as { data?: Record<string, unknown>; errors?: unknown };
  } finally { clearTimeout(timeout); }
}

export class ZarinpalProvider implements PaymentProvider {
  readonly isSandbox = baseUrl().includes("sandbox");

  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    try {
      const result = await postJson("/pg/v4/payment/request.json", {
        merchant_id: merchantId(), amount: tomanToRial(input.amountToman), currency: "IRR",
        description: input.description, callback_url: input.callbackUrl,
      });
      const data = result.data;
      if (data?.code !== 100 || typeof data.authority !== "string" || !data.authority) {
        throw new Error(`gateway:${String(data?.code ?? "REQUEST_FAILED")}`);
      }
      return { authority: data.authority, redirectUrl: `${baseUrl()}/pg/StartPay/${data.authority}` };
    } catch (error) {
      const code = error instanceof Error && error.message.startsWith("gateway:") ? error.message.slice(8) : "NETWORK_ERROR";
      throw new Error(`PAYMENT_PROVIDER_${code}`);
    }
  }

  async verifyPayment(input: { authority: string; amountToman: number }): Promise<VerifyPaymentResult> {
    try {
      const result = await postJson("/pg/v4/payment/verify.json", {
        merchant_id: merchantId(), amount: tomanToRial(input.amountToman), authority: input.authority,
      });
      const data = result.data;
      const code = data?.code ?? "VERIFY_FAILED";
      if (code === 100 || code === 101) return {
        ok: true, alreadyVerified: code === 101, code,
        refId: data?.ref_id == null ? undefined : String(data.ref_id),
        cardPanMasked: data?.card_pan == null ? undefined : String(data.card_pan),
      };
      return networkFailure(typeof code === "string" || typeof code === "number" ? code : String(code));
    } catch { return networkFailure("NETWORK_ERROR"); }
  }
}

export class FakeProvider implements PaymentProvider {
  readonly isSandbox = true;
  constructor(private readonly approved = false, private readonly locale = "fa") {}
  async createPayment(input: CreatePaymentInput): Promise<CreatePaymentResult> {
    void input;
    const authority = `FAKE-${crypto.randomUUID()}`;
    return { authority, redirectUrl: `/${this.locale}/pay/fake/${authority}` };
  }
  async verifyPayment(input: { authority: string; amountToman: number }): Promise<VerifyPaymentResult> {
    void input;
    return this.approved ? { ok: true, alreadyVerified: false, code: 100, refId: `FAKE-${crypto.randomUUID()}` } : networkFailure("FAKE_NOT_APPROVED");
  }
}

export function getPaymentProvider(locale = "fa"): PaymentProvider {
  return (process.env.PAYMENT_PROVIDER || "zarinpal").toLowerCase() === "fake"
    ? new FakeProvider(false, locale) : new ZarinpalProvider();
}
