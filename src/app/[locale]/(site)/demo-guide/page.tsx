import { BookOpen, CalendarDays, KeyRound, Languages, Smartphone, SunMoon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo-accounts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("demoGuide");
  return { title: t("title") };
}

const SCENARIO_KEYS = ["browse", "signup", "register", "wallet", "topup", "organizer", "admin"] as const;

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export default async function DemoGuidePage() {
  const t = await getTranslations("demoGuide");
  const tPanel = await getTranslations("panel");

  const settings = [
    { icon: Languages, text: t("settings.language") },
    { icon: CalendarDays, text: t("settings.calendar") },
    { icon: SunMoon, text: t("settings.theme") },
  ];

  return (
    <div className="w-full min-w-0 space-y-8 pb-4">
      <header className="space-y-3">
        <h1 className="flex items-center gap-2.5 text-3xl font-bold">
          <span className="grid size-11 place-items-center rounded-lg bg-soft text-primary">
            <BookOpen size={22} aria-hidden />
          </span>
          {t("title")}
        </h1>
        <p className="max-w-3xl leading-8 text-muted-foreground">{t("intro")}</p>
      </header>

      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm sm:p-6" aria-labelledby="demo-accounts-title">
        <h2 id="demo-accounts-title" className="text-xl font-bold">
          {t("accountsTitle")}
        </h2>
        <p className="leading-7 text-muted-foreground">{t("accountsIntro")}</p>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <KeyRound size={16} className="text-primary" aria-hidden />
          <span className="font-bold">{t("passwordLabel")}:</span>
          <code dir="ltr" className="rounded-md bg-soft px-2 py-1 font-bold text-primary">
            {DEMO_PASSWORD}
          </code>
        </p>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[36rem] text-start text-sm">
            <thead>
              <tr className="border-b bg-soft/60 text-muted-foreground">
                <th scope="col" className="px-3 py-3 font-bold">{t("accountColumn")}</th>
                <th scope="col" className="px-3 py-3 font-bold">{t("roleColumn")}</th>
                <th scope="col" className="px-3 py-3 font-bold">{t("whatYouCanDoColumn")}</th>
              </tr>
            </thead>
            <tbody>
              {DEMO_ACCOUNTS.map((account) => (
                <tr key={account.username} className="border-b last:border-b-0">
                  <td className="px-3 py-3 font-bold" dir="ltr">{account.username}</td>
                  <td className="px-3 py-3">
                    <span className="inline-flex rounded-full bg-soft px-2 py-0.5 text-xs font-bold text-primary">
                      {tPanel(`role.${account.role}` as "role.PLAYER")}
                    </span>
                  </td>
                  <td className="px-3 py-3">{t(`accountNotes.${account.role}` as "accountNotes.PLAYER")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-5" aria-labelledby="demo-scenarios-title">
        <h2 id="demo-scenarios-title" className="text-xl font-bold">
          {t("scenariosTitle")}
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {SCENARIO_KEYS.map((key) => (
            <article key={key} className="min-w-0 rounded-xl border bg-card p-5 shadow-sm">
              <h3 className="font-bold leading-7">{t(`scenarios.${key}.title` as "scenarios.browse.title")}</h3>
              <ol className="mt-3 list-decimal space-y-2 ps-5 leading-7 text-muted-foreground marker:font-bold marker:text-primary">
                {stringArray(t.raw(`scenarios.${key}.steps`)).map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2" aria-labelledby="demo-settings-title">
        <div className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
          <h2 id="demo-settings-title" className="text-lg font-bold">
            {t("settingsTitle")}
          </h2>
          <ul className="space-y-3">
            {settings.map((setting) => {
              const Icon = setting.icon;
              return (
                <li key={setting.text} className="flex items-start gap-2.5 leading-7 text-muted-foreground">
                  <Icon size={19} className="mt-1 shrink-0 text-primary" aria-hidden />
                  <span>{setting.text}</span>
                </li>
              );
            })}
          </ul>
          <p className="flex items-start gap-2.5 leading-7 text-muted-foreground">
            <Smartphone size={19} className="mt-1 shrink-0 text-primary" aria-hidden />
            <span>
              <span className="font-bold text-foreground">{t("pwaTitle")}. </span>
              {t("pwaText")}
            </span>
          </p>
        </div>

        <div className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
          <h2 className="text-lg font-bold">{t("paymentsTitle")}</h2>
          <p className="leading-7 text-muted-foreground">{t("paymentsText")}</p>
          <h3 className="pt-1 font-bold">{t("resetTitle")}</h3>
          <p className="leading-7 text-muted-foreground">{t("resetText")}</p>
        </div>
      </section>

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6" aria-labelledby="demo-not-included-title">
        <h2 id="demo-not-included-title" className="text-lg font-bold">
          {t("notIncludedTitle")}
        </h2>
        <ul className="mt-3 list-disc space-y-2 ps-5 leading-7 text-muted-foreground marker:text-primary">
          {stringArray(t.raw("notIncluded")).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

    </div>
  );
}
