import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { formatToman } from "@/lib/money";
import { DemoBadge } from "../../demo-badge";

type Props = { params: Promise<{ authority: string }> };

export default function FakePage(props: Props) {
  if (process.env.PAYMENT_PROVIDER !== "fake") notFound();
  return <Suspense><Gateway {...props} /></Suspense>;
}

async function Gateway({ params }: Props) {
  const { authority } = await params;
  const payment = await prisma.payment.findUnique({
    where: { provider_authority: { provider: "FAKE", authority } },
    select: { id: true, amountToman: true, status: true },
  });
  if (!payment || payment.status !== "PENDING") notFound();
  const pid = payment.id;
  const locale = await getLocale();
  const t = await getTranslations("entry");

  async function respond(form: FormData) {
    "use server";
    if (process.env.PAYMENT_PROVIDER !== "fake") notFound();
    const approved = form.get("choice") === "approve";
    const updated = await prisma.payment.updateMany({
      where: { id: pid, authority, provider: "FAKE", status: "PENDING" },
      data: { fakeApproved: approved },
    });
    if (!updated.count) notFound();
    (await cookies()).set("NEXT_LOCALE", locale, { path: "/", sameSite: "lax" });
    const query = new URLSearchParams({ pid, Authority: authority, Status: approved ? "OK" : "NOK" });
    redirect(`/api/payments/callback?${query}`);
  }

  return (
    <section className="mx-auto my-8 max-w-md space-y-5 rounded-xl border bg-card p-6 text-center shadow-sm">
      <DemoBadge fake />
      <h1 className="text-xl font-bold">{t("gateway")}</h1>
      <p>{t("total")}: <strong>{formatToman(payment.amountToman, locale)}</strong></p>
      <form action={respond} className="grid gap-3">
        <button className="action" name="choice" value="approve">{t("approve")}</button>
        <button className="action-outline" name="choice" value="cancel">{t("cancel")}</button>
      </form>
    </section>
  );
}
