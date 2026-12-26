import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatToman } from "@/lib/money";
import { localizedText } from "@/modules/tournaments/localize";

type Props = { params: Promise<{ registrationId: string }> };

export default function PayPage(props: Props) {
  return <Suspense><Summary {...props} /></Suspense>;
}

async function Summary({ params }: Props) {
  const { registrationId } = await params;
  const locale = await getLocale();
  const user = await requireUser(`/${locale}/pay/${encodeURIComponent(registrationId)}`);
  const registration = await prisma.registration.findFirst({
    where: { id: registrationId, userId: user.id },
    select: {
      tournament: { select: { titleFa: true, titleEn: true } },
      section: { select: { nameFa: true, nameEn: true } },
      dormType: { select: { nameFa: true, nameEn: true } },
      entryFeeToman: true, dormFeeToman: true, totalToman: true,
    },
  });
  if (!registration) notFound();
  const t = await getTranslations("entry");
  const { tournament, section, dormType } = registration;
  return (
    <article className="mx-auto my-8 max-w-xl space-y-5 rounded-xl border bg-card p-5">
      <h1 className="text-xl font-bold">{t("summary")}</h1>
      <h2>{localizedText(locale, tournament.titleFa, tournament.titleEn)}</h2>
      <dl className="grid grid-cols-2 gap-3">
        <dt>{t("sectionId")}</dt><dd>{localizedText(locale, section.nameFa, section.nameEn)}</dd>
        <dt>{t("fee")}</dt><dd>{formatToman(registration.entryFeeToman, locale)}</dd>
        {dormType && <>
          <dt>{t("dormTypeId")}: {localizedText(locale, dormType.nameFa, dormType.nameEn)}</dt>
          <dd>{formatToman(registration.dormFeeToman, locale)}</dd>
        </>}
        <dt>{t("total")}</dt><dd className="font-bold">{formatToman(registration.totalToman, locale)}</dd>
      </dl>
      <p>{t("next")}</p>
    </article>
  );
}
