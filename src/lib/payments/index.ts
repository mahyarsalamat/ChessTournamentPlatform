import type { Prisma, PaymentProvider as Provider } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ensureWalletInTx, writeAuditInTx, creditWalletInTx } from "@/modules/wallet/service";
import { effectiveCommissionPercent, splitEntryFee, validTopup } from "@/modules/wallet/calc";
import { FakeProvider, getPaymentProvider, type PaymentProvider } from "./provider";

export * from "./provider";

const paymentSelect = { id: true, status: true, refId: true, cardPanMasked: true } as const;

function appUrl() { return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""); }
function providerFor(row: { provider: Provider; fakeApproved: boolean }): PaymentProvider {
  if (row.provider === "WALLET") throw new Error("INVALID_GATEWAY");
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

async function lockRegistration(tx: Prisma.TransactionClient, id: string, userId: string) {
  await tx.$queryRaw`SELECT id FROM "Registration" WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`;
  return tx.registration.findUniqueOrThrow({
    where: { id, userId },
    select: {
      id: true, status: true, reservedUntil: true, totalToman: true, entryFeeToman: true,
      tournament: { select: { commissionPercentOverride: true, organizer: { select: { defaultCommissionPercent: true } } } },
    },
  });
}

type LockedRegistration = Awaited<ReturnType<typeof lockRegistration>>;

function reserved(registration: LockedRegistration) {
  return registration.status === "PENDING_PAYMENT" && registration.reservedUntil && registration.reservedUntil > new Date();
}

async function confirmRegistration(tx: Prisma.TransactionClient, registration: LockedRegistration, provider: Provider) {
  const { id, tournament, entryFeeToman } = registration;
  await tx.registration.update({ where: { id }, data: { status: "CONFIRMED", reservedUntil: null, paymentMethod: provider } });
  const percent = effectiveCommissionPercent(tournament.commissionPercentOverride, tournament.organizer.defaultCommissionPercent);
  const split = splitEntryFee(entryFeeToman, percent);
  await tx.ledgerEntry.upsert({ where: { registrationId: id }, create: { registrationId: id, ...split }, update: split });
}

export function settleWalletPayment(registrationId: string, userId: string) {
  return prisma.$transaction(async tx => {
    const registration = await lockRegistration(tx, registrationId, userId);
    if (registration.status === "CONFIRMED") {
      return tx.payment.findFirstOrThrow({ where: { registrationId, userId, status: "PAID", provider: "WALLET" }, select: { id: true } });
    }
    const wallet = await ensureWalletInTx(tx, userId);
    if (!reserved(registration)) throw new Error("REGISTRATION_NOT_RESERVED");
    const amountToman = registration.totalToman;
    if (amountToman <= 0) throw new Error("INVALID_PAYMENT_AMOUNT");
    const balanceAfter = wallet.balanceToman - amountToman;
    if (balanceAfter < 0) throw new Error("INSUFFICIENT_BALANCE");
    await tx.wallet.update({ where: { id: wallet.id }, data: { balanceToman: balanceAfter } });
    const payment = await tx.payment.create({ data: {
      registrationId, userId, amountToman, purpose: "REGISTRATION", provider: "WALLET", status: "PAID", paidAt: new Date(),
    }, select: { id: true } });
    await tx.walletTransaction.create({ data: {
      walletId: wallet.id, registrationId, paymentId: payment.id, type: "PAYMENT", amountToman: -amountToman, balanceAfter,
    } });
    await confirmRegistration(tx, registration, "WALLET");
    return payment;
  });
}

export async function startWalletTopup(userId: string, amountToman: number, locale = "fa") {
  if (!validTopup(amountToman)) throw new Error("INVALID_TOPUP_AMOUNT");
  const provider = getPaymentProvider(locale);
  if (!provider.isSandbox) throw new Error("DEMO_ONLY");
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
    const payment = await tx.payment.findUnique({ where: { id: paymentId } });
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
    const registration = await lockRegistration(tx, payment.registrationId!, payment.userId);
    if (!reserved(registration)) {
      const expired = registration.status === "EXPIRED" || registration.status === "PENDING_PAYMENT";
      const code = expired ? "REGISTRATION_EXPIRED_REFUNDED" : "REGISTRATION_UNAVAILABLE_REFUNDED";
      const wallet = await ensureWalletInTx(tx, payment.userId);
      await creditWalletInTx(tx, wallet, payment.amountToman, "REFUND", payment.id, expired ? "registration-expired-refund" : "registration-unavailable-refund");
      await writeAuditInTx(tx, null, code, "Registration", registration.id, { paymentId, amountToman: payment.amountToman });
      return { code, paymentId };
    }
    await confirmRegistration(tx, registration, payment.provider);
    return { code: "PAID", paymentId };
  }, { isolationLevel: "ReadCommitted" });
}
