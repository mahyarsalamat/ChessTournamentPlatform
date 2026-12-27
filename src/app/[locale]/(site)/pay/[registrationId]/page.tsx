import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Link } from "@/lib/i18n/navigation";
import { settleWalletPayment, startRegistrationPayment } from "@/lib/payments";
import { getWalletBalance } from "@/modules/wallet/service";
import { DemoBadge } from "../demo-badge";
import { Checkout } from "./checkout";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatToman } from "@/lib/money";
import { localizedText } from "@/modules/tournaments/localize";

type Props = { params: Promise<{ registrationId: string }>; searchParams: Promise<{ error?: string }> };

export default function PayPage(props: Props) {
  return <Suspense><Summary {...props} /></Suspense>;
}

async function Summary({ params, searchParams }: Props) {
  const { registrationId } = await params;
  const locale = await getLocale();
  const path = `/${locale}/pay/${encodeURIComponent(registrationId)}`;
  const user = await requireUser(path);
  const registration = await prisma.registration.findFirst({
    where: { id: registrationId, userId: user.id },
    select: {
      status: true, reservedUntil: true,
      payments: { where: { status: "PAID", userId: user.id }, orderBy: { paidAt: "desc" }, take: 1, select: { id: true } },
      tournament: { select: { titleFa: true, titleEn: true, slug: true } },
      section: { select: { nameFa: true, nameEn: true } },
      dormType: { select: { nameFa: true, nameEn: true } },
      entryFeeToman: true, dormFeeToman: true, totalToman: true,
    },
  });
  if (!registration) notFound();
  if (registration.status === "CONFIRMED") {
    const payment = registration.payments[0];
    redirect(payment ? `/${locale}/pay/result/${payment.id}` : `/${locale}/registrations`);
  }
  const t = await getTranslations("entry");
  const { tournament, section, dormType } = registration;
  const href = `/tournaments/${tournament.slug}`;
  const expiresAt = registration.reservedUntil?.getTime();
  if (registration.status !== "PENDING_PAYMENT" || !expiresAt || expiresAt <= new Date().getTime()) {
    return <article className="mx-auto my-8 max-w-xl space-y-4 rounded-xl border bg-card p-5">
      <h1 className="text-xl font-bold">{localizedText(locale, tournament.titleFa, tournament.titleEn)}</h1>
      <p>{t(registration.status === "CANCELED" ? "reservationCanceled" : "expired")}</p>
      <Link href={href} className="action">{t("back")}</Link>
    </article>;
  }

  const balance = await getWalletBalance(user.id);
  const error = (await searchParams).error;
  async function payRegistrationFromWallet(registrationId: string) {
    "use server";
    const owner = await requireUser(path);
    let paymentId: string;
    try {
      paymentId = (await settleWalletPayment(registrationId, owner.id)).id;
    } catch (cause) {
      const insufficient = cause instanceof Error && cause.message === "INSUFFICIENT_BALANCE";
      redirect(`${path}?error=${insufficient ? "balance" : "start"}`);
    }
    redirect(`/${locale}/pay/result/${paymentId}`);
  }
  async function pay() {
    "use server";
    const owner = await requireUser(path);
    let url: string;
    try {
      const payment = await startRegistrationPayment(registrationId, owner.id, locale);
      url = payment.redirectUrl;
    } catch {
      redirect(`${path}?error=start`);
    }
    (await cookies()).set("NEXT_LOCALE", locale, { path: "/", sameSite: "lax" });
    redirect(url);
  }
  return (
    <article className="mx-auto my-8 max-w-xl space-y-5 rounded-xl border bg-card p-5">
      <h1 className="text-xl font-bold">{t("summary")}</h1>
      <DemoBadge />
      <h2>{localizedText(locale, tournament.titleFa, tournament.titleEn)}</h2>
      <dl className="grid grid-cols-2 gap-3">
        <dt>{t("sectionId")}</dt><dd>{localizedText(locale, section.nameFa, section.nameEn)}</dd>
        <dt>{t("fee")}</dt><dd>{formatToman(registration.entryFeeToman, locale)}</dd>
        <dt>{t("dormTypeId")}: {dormType ? localizedText(locale, dormType.nameFa, dormType.nameEn) : t("none")}</dt>
        <dd>{formatToman(registration.dormFeeToman, locale)}</dd>
        <dt>{t("total")}</dt><dd className="font-bold">{formatToman(registration.totalToman, locale)}</dd>
      </dl>
      {error === "start" && <p role="alert">{t("startError")}</p>}
      <Checkout expiresAt={expiresAt} tournament={href} action={pay} balance={balance}
        sufficient={balance >= registration.totalToman} walletAction={payRegistrationFromWallet.bind(null, registrationId)} />
    </article>
  );
}
