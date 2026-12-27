import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { Link } from "@/lib/i18n/navigation";
import { formatToman } from "@/lib/money";
import { localizedText } from "@/modules/tournaments/localize";
import { DemoBadge } from "../../demo-badge";

type Props = { params: Promise<{ paymentId: string }> };

export default function ResultPage(props: Props) {
  return <Suspense><Result {...props} /></Suspense>;
}

async function Result({ params }: Props) {
  const { paymentId } = await params;
  const locale = await getLocale();
  const user = await requireUser(`/${locale}/pay/result/${paymentId}`);
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, userId: user.id },
    select: {
      status: true, purpose: true, provider: true, amountToman: true, refId: true,
      registration: { select: {
        id: true, status: true, reservedUntil: true,
        tournament: { select: { titleFa: true, titleEn: true } },
      } },
      walletTransactions: {
        where: { type: "REFUND", note: { in: ["registration-expired-refund", "registration-unavailable-refund"] } },
        select: { note: true }, take: 1,
      },
    },
  });
  if (!payment) notFound();

  const [t, nav] = await Promise.all([getTranslations("entry"), getTranslations("nav")]);
  const { registration, status, purpose } = payment;
  const paid = status === "PAID";
  const refunded = paid && payment.walletTransactions.length > 0;
  const wallet = paid && (refunded || purpose === "WALLET_TOPUP");
  const retry = (status === "FAILED" || status === "CANCELED") &&
    registration?.status === "PENDING_PAYMENT" && registration.reservedUntil &&
    registration.reservedUntil > new Date();
  const refundMessage = payment.walletTransactions[0]?.note === "registration-unavailable-refund" ? t("unavailableRefund") : t("refunded");
  const heading = paid
    ? refunded ? refundMessage : wallet ? t("credited") : t("confirmed")
    : status === "PENDING" ? t("pending") : status === "CANCELED" ? t("canceled") : t("paymentFailed");

  return (
    <section className="mx-auto my-8 max-w-lg space-y-5 rounded-xl border bg-card p-5 shadow-sm sm:p-8">
      <DemoBadge fake={payment.provider === "FAKE" || payment.provider === "WALLET"} />
      <h1 className="text-xl font-bold">{heading}</h1>
      {registration && <p>{localizedText(locale, registration.tournament.titleFa, registration.tournament.titleEn)}</p>}
      <p>{t("total")}: {formatToman(payment.amountToman, locale)}</p>
      {payment.refId && <p className="break-all">{t("reference")}: <bdi>{payment.refId}</bdi></p>}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {retry && <Link className="action" href={`/pay/${registration.id}`}>{t("resume")}</Link>}
        {wallet || purpose === "WALLET_TOPUP" ? (
          <Link className="action" href="/wallet">{nav("wallet")}</Link>
        ) : (
          <Link className={retry ? "action-outline" : "action"} href="/registrations">{nav("registrations")}</Link>
        )}
        <Link className="action-outline" href="/tournaments">{nav("tournaments")}</Link>
      </div>
    </section>
  );
}
