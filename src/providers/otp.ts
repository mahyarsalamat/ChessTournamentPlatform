import { isVerificationRequired } from "../modules/auth/verification";

/**
 * Provider seam for one-time codes. Sign-up does not use verification codes;
 * future SMS/email delivery plugs in here and must stay behind
 * REQUIRE_VERIFICATION.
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

/** Stub sender: deliberately does nothing and stores nothing. */
export class NoopOtpSender implements OtpSender {
  async send(): Promise<void> {
    // Intentionally empty: no SMS or email is delivered.
  }
}

export function createOtpSender(provider: string | undefined = process.env.OTP_PROVIDER): OtpSender {
  if (!isVerificationRequired()) {
    throw new Error("Verification is disabled; set REQUIRE_VERIFICATION=true to enable OTP delivery.");
  }
  if (!provider || provider === "noop") return new NoopOtpSender();
  throw new Error(`Unsupported OTP provider: ${provider}`);
}
