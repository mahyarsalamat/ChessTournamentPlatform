import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { Link } from "@/lib/i18n/navigation";
import { startWalletTopup } from "@/lib/payments";
import { formatToman } from "@/lib/money";
import { formatNumber } from "@/lib/numbers";
import { formatDateTime } from "@/lib/dates";
import { parseTopup } from "@/modules/wallet/calc";
import { Topup } from "./topup";

type Props = { searchParams: Promise<{ page?: string; error?: string }> };
const pageSize = 20;

export default function WalletPage(props: Props) {
  return <Suspense><Wallet {...props} /></Suspense>;
}

async function Wallet({ searchParams }: Props) {
  const locale = await getLocale();
  const path = `/${locale}/wallet`;
  const user = await requireUser(path);
  const t = await getTranslations("wallet");
  const query = await searchParams;
  const requested = Number(query.page);
  const wallet = await prisma.wallet.findUnique({
    where: { userId: user.id },
    select: { id: true, balanceToman: true, _count: { select: { transactions: true } } },
  });
  const pages = Math.max(1, Math.ceil((wallet?._count.transactions ?? 0) / pageSize));
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1;
  const transactions = wallet ? await prisma.walletTransaction.findMany({
    where: { walletId: wallet.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * pageSize, take: pageSize,
    select: { id: true, createdAt: true, type: true, amountToman: true },
  }) : [];

  async function topup(data: FormData) {
    "use server";
    const owner = await requireUser(path);
    const amount = parseTopup(String(data.get("amount") ?? ""));
    if (amount === null) redirect(`${path}?error=amount`);
    let url: string;
    try {
      url = (await startWalletTopup(owner.id, amount, locale)).redirectUrl;
    } catch {
      redirect(`${path}?error=start`);
    }
    (await cookies()).set("NEXT_LOCALE", locale, { path: "/", sameSite: "lax" });
    redirect(url);
  }

  return <article className="mx-auto my-6 max-w-2xl space-y-5">
    <header className="space-y-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{t("title")}</h1>
        <span className="rounded-md bg-amber-100 px-3 py-2 text-sm font-bold text-amber-950 dark:bg-amber-900 dark:text-amber-50">{t("demo")}</span>
      </div>
      <p className="rounded-lg bg-soft p-4">{t("balance")}
        <strong className="mt-1 block text-2xl tabular-nums">{formatToman(wallet?.balanceToman ?? 0, locale)}</strong>
      </p>
      {query.error && <p role="alert">{query.error === "amount" ? t("invalid") : t("startError")}</p>}
      <Topup action={topup} />
    </header>
    <section className="rounded-xl border bg-card p-5">
      <h2 className="mb-3 text-lg font-bold">{t("history")}</h2>
      {!transactions.length && <p>{t("empty")}</p>}
      <ul className="divide-y">
        {transactions.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div>{t(row.type)}<time className="block text-sm text-muted-foreground" dateTime={row.createdAt.toISOString()}>{formatDateTime(row.createdAt, locale)}</time></div>
          <bdi className="font-bold tabular-nums">{formatToman(row.amountToman, locale)}</bdi>
        </li>)}
      </ul>
      {pages > 1 && <nav className="mt-3 flex flex-wrap items-center justify-between gap-2" aria-label={t("history")}>
        {page > 1 && <Link className="action-outline" href={`/wallet?page=${page - 1}`}>{t("previous")}</Link>}
        <span>{t("page", { current: formatNumber(page, locale), total: formatNumber(pages, locale) })}</span>
        {page < pages && <Link className="action-outline" href={`/wallet?page=${page + 1}`}>{t("next")}</Link>}
      </nav>}
    </section>
  </article>;
}
