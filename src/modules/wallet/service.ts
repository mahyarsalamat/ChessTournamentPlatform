import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { assertAdmin, PanelError, type PanelActor } from "@/modules/panel/errors";
import { applyWalletAmount, canApplyAdjustment } from "./calc";

type Tx = Prisma.TransactionClient;

export async function ensureWalletInTx(tx: Tx, userId: string): Promise<{ id: string; balanceToman: number }> {
  await tx.wallet.createMany({ data: [{ userId }], skipDuplicates: true });
  // All balance writers must read the balance after acquiring the lock.
  const [wallet] = await tx.$queryRaw<{ id: string; balanceToman: number }[]>`
    SELECT id, "balanceToman" FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE`;
  return wallet;
}

export async function creditWalletInTx(
  tx: Tx,
  wallet: { id: string; balanceToman: number },
  amountToman: number,
  type: "TOPUP" | "REFUND",
  paymentId: string,
  note: string,
) {
  if (!Number.isSafeInteger(amountToman) || amountToman <= 0) throw new Error("INVALID_WALLET_CREDIT");
  const balanceAfter = applyWalletAmount(wallet.balanceToman, amountToman);
  await tx.wallet.update({ where: { id: wallet.id }, data: { balanceToman: balanceAfter } });
  return tx.walletTransaction.create({
    data: { walletId: wallet.id, type, amountToman, balanceAfter, paymentId, note },
  });
}

export async function writeAuditInTx(
  tx: Tx,
  actorId: string | null,
  action: string,
  entity: string,
  entityId: string,
  meta: Record<string, unknown> = {},
): Promise<void> {
  await tx.auditLog.create({
    data: { actorId, action, entity, entityId, meta: meta as Prisma.InputJsonValue },
  });
}

export async function getWalletBalance(userId: string): Promise<number> {
  const wallet = await prisma.wallet.findUnique({ where: { userId }, select: { balanceToman: true } });
  return wallet?.balanceToman ?? 0;
}

/**
 * Cancels a registration and refunds its full paid total to the owner's
 * wallet. Idempotent against double refunds: an already-canceled
 * registration is rejected instead of crediting twice. Runs in one
 * transaction together with the ledger removal and the audit entry.
 */
export async function refundRegistrationToWallet(actor: PanelActor, registrationId: string) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Registration" WHERE id = ${registrationId} FOR UPDATE`;
    const registration = await tx.registration.findUnique({
      where: { id: registrationId },
      select: {
        id: true,
        userId: true,
        tournamentId: true,
        status: true,
        totalToman: true,
        entryFeeToman: true,
        dormFeeToman: true,
      },
    });
    if (!registration) throw new PanelError("notFound");
    if (registration.status === "CANCELED") throw new PanelError("alreadyCanceled");
    if (registration.status === "EXPIRED") throw new PanelError("alreadyCanceled");

    let creditedToman = 0;
    let balanceAfter: number | null = null;
    if (registration.status === "CONFIRMED" && registration.totalToman > 0) {
      const wallet = await ensureWalletInTx(tx, registration.userId);
      creditedToman = registration.totalToman;
      balanceAfter = applyWalletAmount(wallet.balanceToman, creditedToman);
      await tx.wallet.update({ where: { id: wallet.id }, data: { balanceToman: balanceAfter } });
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: "REFUND",
          amountToman: creditedToman,
          balanceAfter,
          registrationId: registration.id,
          note: "registration-refund",
        },
      });
      await tx.ledgerEntry.deleteMany({ where: { registrationId: registration.id } });
    }

    await tx.registration.update({
      where: { id: registration.id },
      data: { status: "CANCELED", reservedUntil: null },
    });

    await writeAuditInTx(tx, actor?.id ?? null, "REGISTRATION_REFUNDED", "Registration", registration.id, {
      userId: registration.userId,
      tournamentId: registration.tournamentId,
      creditedToman,
      entryFeeToman: registration.entryFeeToman,
      dormFeeToman: registration.dormFeeToman,
      balanceAfter,
    });

    return { registrationId: registration.id, creditedToman, balanceAfter };
  });
}

export async function adjustWallet(
  actor: PanelActor,
  input: { userId: string; amountToman: number; reason: string },
) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: input.userId }, select: { id: true, username: true } });
    if (!user) throw new PanelError("userNotFound");
    const wallet = await ensureWalletInTx(tx, user.id);
    if (!canApplyAdjustment(wallet.balanceToman, input.amountToman)) {
      throw new PanelError("insufficientBalance");
    }
    const balanceAfter = applyWalletAmount(wallet.balanceToman, input.amountToman);
    await tx.wallet.update({ where: { id: wallet.id }, data: { balanceToman: balanceAfter } });
    const transaction = await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: "ADJUSTMENT",
        amountToman: input.amountToman,
        balanceAfter,
        note: input.reason,
      },
      select: { id: true },
    });
    await writeAuditInTx(tx, actor?.id ?? null, "WALLET_ADJUSTED", "User", user.id, {
      username: user.username,
      amountToman: input.amountToman,
      balanceAfter,
      reason: input.reason,
      walletTransactionId: transaction.id,
    });
    return { userId: user.id, username: user.username, balanceAfter, transactionId: transaction.id };
  });
}
