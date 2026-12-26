/**
 * Provider seam for one-time codes. The demo has no verification codes and
 * never calls this interface; future SMS/email delivery plugs in here.
 */

export type OtpChannel = "sms" | "email";

export type OtpMessage = {
  channel: OtpChannel;
  recipient: string;
  code: string;
  expiresInSeconds: number;
};

export interface OtpSender {
  send(message: OtpMessage): Promise<void>;
}

/** Demo stub: deliberately does nothing and stores nothing. */
export class NoopOtpSender implements OtpSender {
  async send(): Promise<void> {
    // Intentionally empty: no SMS or email is sent in the demo.
  }
}

export function createOtpSender(provider: string | undefined = process.env.OTP_PROVIDER): OtpSender {
  if (!provider || provider === "noop") return new NoopOtpSender();
  throw new Error(`Unsupported OTP provider: ${provider}`);
}
