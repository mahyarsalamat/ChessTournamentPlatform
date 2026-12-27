import { Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { Link } from "@/lib/i18n/navigation";
import { formatToman } from "@/lib/money";
import { localizedText } from "@/modules/tournaments/localize";

export default function RegistrationsPage() {
  return <Suspense><Registrations /></Suspense>;
}

async function Registrations() {
  const locale = await getLocale();
  const user = await requireUser(`/${locale}/registrations`);
  const [rows, nav, status, t] = await Promise.all([
    prisma.registration.findMany({
      where: { userId: user.id }, orderBy: { createdAt: "desc" },
      select: {
        id: true, createdAt: true, status: true, reservedUntil: true, totalToman: true,
        tournament: { select: { slug: true, titleFa: true, titleEn: true } },
        section: { select: { nameFa: true, nameEn: true } },
      },
    }),
    getTranslations("nav"), getTranslations("panel.status"), getTranslations("entry"),
  ]);
  const now = new Date();
  return (
    <section className="mx-auto max-w-3xl space-y-5 py-8">
      <h1 className="text-2xl font-bold">{nav("registrations")}</h1>
      {!rows.length && <p>{t("emptyRegistrations")}</p>}
      <ul className="space-y-4">
        {rows.map(({ id, tournament, section, createdAt, totalToman, status: state, reservedUntil }) => {
          const expired = state === "PENDING_PAYMENT" && (!reservedUntil || reservedUntil <= now);
          return (
            <li key={id} className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Link href={`/tournaments/${tournament.slug}`} className="inline-flex min-h-11 items-center font-bold hover:underline">
                  {localizedText(locale, tournament.titleFa, tournament.titleEn)}
                </Link>
                <p>{localizedText(locale, section.nameFa, section.nameEn)}</p>
                <p className="mt-2 flex flex-wrap gap-x-4 text-sm">
                  <strong>{status(expired ? "EXPIRED" : state)}</strong>
                  <span>{formatToman(totalToman, locale)}</span>
                  <time dateTime={createdAt.toISOString()}>{formatDate(createdAt, locale)}</time>
                </p>
              </div>
              {state === "PENDING_PAYMENT" && !expired && (
                <Link className="action" href={`/pay/${id}`}>{t("resume")}</Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
