import { prisma } from "@/lib/db";
import { ensureWalletInTx, writeAuditInTx, creditWalletInTx } from "@/modules/wallet/service";
import { effectiveCommissionPercent, splitEntryFee } from "@/modules/wallet/calc";
import { FakeProvider, getPaymentProvider, type PaymentProvider } from "./provider";

export * from "./provider";

const paymentSelect = { id: true, status: true, refId: true, cardPanMasked: true } as const;

function appUrl() { return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""); }
function providerFor(row: { provider: "FAKE" | "ZARINPAL"; fakeApproved: boolean }): PaymentProvider {
  return row.provider === "FAKE" ? new FakeProvider(row.fakeApproved) : getPaymentProvider();
}

export async function startRegistrationPayment(registrationId: string, userId: string, locale = "fa") {
  const provider = getPaymentProvider(locale);
  const payment = await prisma.$transaction(async tx => {
    const registration = await tx.registration.findFirst({ where: { id: registrationId, userId }, include: { tournament: true } });
    if (!registration || registration.status !== "PENDING_PAYMENT" || !registration.reservedUntil || registration.reservedUntil <= new Date()) throw new Error("REGISTRATION_NOT_RESERVED");
    await tx.payment.updateMany({ where: { registrationId, status: "PENDING" }, data: { status: "CANCELED", failureCode: "SUPERSEDED" } });
    return tx.payment.create({ data: { userId, registrationId, purpose: "REGISTRATION", amountToman: registration.totalToman, provider: provider instanceof FakeProvider ? "FAKE" : "ZARINPAL" } });
  });
  try {
    const result = await provider.createPayment({ amountToman: payment.amountToman, description: `Registration ${registrationId}`, callbackUrl: `${appUrl()}/api/payments/callback?pid=${payment.id}` });
    await prisma.payment.update({ where: { id: payment.id }, data: { authority: result.authority } });
    return { paymentId: payment.id, redirectUrl: result.redirectUrl };
  } catch (error) {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED", failureCode: error instanceof Error ? error.message : "PROVIDER_ERROR" } });
    throw error;
  }
}

export async function startWalletTopup(userId: string, amountToman: number) {
  if (!Number.isSafeInteger(amountToman) || amountToman < 10_000 || amountToman > 50_000_000) throw new Error("INVALID_TOPUP_AMOUNT");
  const provider = getPaymentProvider();
  const payment = await prisma.payment.create({ data: { userId, purpose: "WALLET_TOPUP", amountToman, provider: provider instanceof FakeProvider ? "FAKE" : "ZARINPAL" } });
  try {
    const result = await provider.createPayment({ amountToman, description: `Wallet top-up ${userId}`, callbackUrl: `${appUrl()}/api/payments/callback?pid=${payment.id}` });
    await prisma.payment.update({ where: { id: payment.id }, data: { authority: result.authority } });
    return { paymentId: payment.id, redirectUrl: result.redirectUrl };
  } catch (error) {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED", failureCode: error instanceof Error ? error.message : "PROVIDER_ERROR" } });
    throw error;
  }
}

export async function finalizePayment(paymentId: string, returnedAuthority: string, returnedStatus: string) {
  return prisma.$transaction(async tx => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`;
    if (!rows.length) throw new Error("PAYMENT_NOT_FOUND");
    const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { registration: { include: { tournament: { include: { organizer: true } } } } } });
    if (!payment) throw new Error("PAYMENT_NOT_FOUND");
    if (payment.status === "PAID") return { code: "PAID", ...paymentSelect, ...payment };
    if (!payment.authority || payment.authority !== returnedAuthority) throw new Error("PAYMENT_AUTHORITY_MISMATCH");
    if (returnedStatus.toUpperCase() === "NOK") { await tx.payment.update({ where: { id: payment.id }, data: { status: "CANCELED", failureCode: "NOK" } }); return { code: "CANCELED", paymentId }; }
    const verified = await providerFor(payment).verifyPayment({ authority: payment.authority, amountToman: payment.amountToman });
    if (!verified.ok) { await tx.payment.update({ where: { id: payment.id }, data: { status: "FAILED", failureCode: String(verified.code) } }); return { code: "FAILED", paymentId, failureCode: String(verified.code) }; }
    await tx.payment.update({ where: { id: payment.id }, data: { status: "PAID", refId: verified.refId, cardPanMasked: verified.cardPanMasked, paidAt: new Date() } });
    if (payment.purpose === "WALLET_TOPUP") {
      const wallet = await ensureWalletInTx(tx, payment.userId);
      await creditWalletInTx(tx, wallet, payment.amountToman, "TOPUP", payment.id, "payment-topup");
      return { code: "PAID", paymentId };
    }
    const registration = payment.registration!;
    const now = new Date();
    if (registration.status === "EXPIRED" || (registration.reservedUntil && registration.reservedUntil <= now)) {
      const wallet = await ensureWalletInTx(tx, payment.userId);
      await creditWalletInTx(tx, wallet, payment.amountToman, "REFUND", payment.id, "registration-expired-refund");
      await writeAuditInTx(tx, null, "REGISTRATION_EXPIRED_REFUNDED", "Registration", registration.id, { paymentId, amountToman: payment.amountToman });
      return { code: "REGISTRATION_EXPIRED_REFUNDED", paymentId };
    }
    await tx.registration.update({ where: { id: registration.id }, data: { status: "CONFIRMED", reservedUntil: null, paymentMethod: payment.provider } });
    const commissionPercent = effectiveCommissionPercent(registration.tournament.commissionPercentOverride, registration.tournament.organizer.defaultCommissionPercent);
    const split = splitEntryFee(registration.entryFeeToman, commissionPercent);
    await tx.ledgerEntry.upsert({ where: { registrationId: registration.id }, create: { registrationId: registration.id, ...split }, update: split });
    return { code: "PAID", paymentId };
  }, { isolationLevel: "ReadCommitted" });
}
