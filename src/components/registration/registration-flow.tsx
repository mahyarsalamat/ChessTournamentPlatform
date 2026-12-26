"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import { DatePickerField } from "@/components/date-picker";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import type { Calendar } from "@/lib/dates";
import { formatToman } from "@/lib/money";
import { formatNumber } from "@/lib/numbers";
import { quoteAction, reserveAction } from "@/lib/registration/actions";
import { registrationSchema, type EntryForm } from "@/lib/registration/form";
import type { getAvailability } from "@/lib/registration";
import type { ProvinceOption, RegistrationPrefill } from "@/modules/profiles/queries";
import type { TournamentDetailData } from "@/modules/tournaments/service";
import { localizedText } from "@/modules/tournaments/localize";

type Prefill = RegistrationPrefill & { phone: string | null };
type Props = {
  tournament: TournamentDetailData;
  prefill: Prefill | null;
  active: { id: string; status: string } | null;
  provinces: ProvinceOption[];
  calendar: Calendar;
  locale: Locale;
  today: string;
  opensOnLabel: string;
  variant: "bar" | "header";
};

const button = "inline-flex min-h-11 items-center justify-center rounded-md bg-highlight px-5 text-sm font-bold text-highlight-foreground disabled:opacity-50";

function FullNotice({ organizer }: Pick<TournamentDetailData, "organizer">) {
  const t = useTranslations("entry");
  return <div role="alert" className="rounded-lg border bg-background p-3 text-sm">
    <p>{t("fullNotice")}</p>
    <div className="flex flex-wrap gap-x-4 text-primary underline">
      {organizer.contactPhone && <a className="inline-flex min-h-11 items-center" dir="ltr" href={`tel:${organizer.contactPhone}`}>{organizer.contactPhone}</a>}
      {organizer.telegramUrl && <a className="inline-flex min-h-11 items-center" href={organizer.telegramUrl}>{t("telegram")}</a>}
      <Link className="inline-flex min-h-11 items-center" href={`/organizers/${organizer.slug}`}>{t("organizer")}</Link>
    </div>
  </div>;
}

export function RegistrationFlow(props: Props) {
  const { active, tournament, locale, prefill, variant } = props;
  const t = useTranslations("entry");
  const labels = useTranslations("tournaments.registration");
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const style = `${button} ${variant === "bar" ? "w-full" : ""}`;
  if (active?.status === "CONFIRMED") return <p role="status">{t("confirmed")}</p>;
  if (active) return <Link className={style} href={`/pay/${active.id}`}>{t("resume")}</Link>;
  if (tournament.registration === "not_open") return <p>{labels("notOpenDescription", { date: props.opensOnLabel })}</p>;
  if (tournament.registration === "closed" || tournament.isPast) return <p>{labels("closedTitle")}</p>;
  if (tournament.seats.isFull) return <FullNotice organizer={tournament.organizer} />;
  if (!prefill) {
    const next = `/${locale}/tournaments/${tournament.slug}`;
    return <Link className={style} href={`/login?next=${encodeURIComponent(next)}`}>{labels("register")}</Link>;
  }
  return <Dialog open={open} onOpenChange={next => {
    if (!next && dirty && !window.confirm(t("discard"))) return;
    setDirty(false);
    setOpen(next);
  }}>
    <DialogTrigger className={style}>{labels("register")}</DialogTrigger>
    <DialogContent dir={locale === "fa" ? "rtl" : "ltr"}>
      <header className="flex items-center justify-between gap-3 border-b px-4 py-2">
        <div>
          <DialogTitle className="font-bold">{t("title")}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">{localizedText(locale, tournament.titleFa, tournament.titleEn)}</DialogDescription>
        </div>
        <DialogClose aria-label={t("close")} className="grid size-11 shrink-0 place-items-center"><X aria-hidden /></DialogClose>
      </header>
      {open && <EntryFields {...props} prefill={prefill} onDirty={setDirty} />}
    </DialogContent>
  </Dialog>;
}

type Quote = Awaited<ReturnType<typeof quoteAction>>;
function useQuote(key: string) {
  const [last, setLast] = useState<{ key: string; result: Quote | null }>();
  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      const result = await quoteAction(JSON.parse(key)).catch(() => null);
      if (current) setLast({ key, result });
    }, 300);
    return () => { current = false; clearTimeout(timer); };
  }, [key]);
  return last?.key === key ? last.result : undefined;
}

function EntryFields({ tournament, prefill, calendar, today, locale, provinces, onDirty }: Props & { prefill: Prefill; onDirty: (dirty: boolean) => void }) {
  const router = useRouter();
  const t = useTranslations("entry");
  const p = useTranslations("profile");
  const needsId = tournament.requiredFields.includes("nationalId");
  const incomplete = !prefill.firstName || !prefill.lastName || !prefill.gender || !prefill.birthDate || !prefill.phone || (needsId && !prefill.nationalId);
  const [availability, setAvailability] = useState<Awaited<ReturnType<typeof getAvailability>>>();
  const [failure, setFailure] = useState("");
  const { register, control, handleSubmit, setValue, formState: { isDirty, isSubmitting, errors } } = useForm<EntryForm>({
    resolver: zodResolver(registrationSchema(needsId), undefined, { raw: true }),
    defaultValues: {
      ...Object.fromEntries(Object.entries(prefill).map(([key, value]) => [key, String(value ?? "")])),
      tournamentId: tournament.id, sectionId: tournament.sections.find(s => !s.seats.isFull)?.id ?? "",
      dormTypeId: "", accommodation: false, nationalIdConsent: false,
    },
  });
  useEffect(() => { onDirty(isDirty); }, [isDirty, onDirty]);
  const values = useWatch({ control });
  const { tournamentId, sectionId, birthDate, gender, cityId, ratingClassical, ratingRapid, ratingBlitz, accommodation } = values;
  const dormTypeId = accommodation ? values.dormTypeId : "";
  const result = useQuote(JSON.stringify({ tournamentId, sectionId, birthDate, gender, cityId, ratingClassical, ratingRapid, ratingBlitz, dormTypeId }));
  const quote = result && "quote" in result ? result.quote : null;
  const error = result === null ? t("failed") : result && "error" in result
    ? ("reason" in result && result.reason ? t(`reason.${result.reason}`) : result.error === "INVALID_FORM" ? t("invalid") : t("failed")) : "";
  const cities = provinces.find(item => item.id === values.provinceId)?.cities ?? [];
  const remaining = (field: "sectionId" | "dormTypeId", id: string) => {
    const list = field === "sectionId" ? availability?.sections : availability?.dormTypes;
    const items = field === "sectionId" ? tournament.sections : tournament.dorms;
    return list?.find(item => item.id === id)?.remaining ?? items.find(item => item.id === id)?.seats.left ?? 0;
  };
  const blocked = !sectionId || !remaining("sectionId", sectionId) || (accommodation && (!dormTypeId || !remaining("dormTypeId", dormTypeId)));
  const choices = (field: "sectionId" | "dormTypeId") => (
    <fieldset className="space-y-2">
      <legend className="font-bold">{t(field)}</legend>
      {(field === "sectionId" ? tournament.sections : tournament.dorms).map(item => {
        const left = remaining(field, item.id);
        return <label key={item.id} className="flex min-h-11 items-center gap-3 rounded-lg border p-3 has-checked:border-primary has-disabled:opacity-60">
          <input type="radio" {...register(field)} value={item.id} disabled={!left} />
          <span>{localizedText(locale, item.nameFa, item.nameEn)} {"priceToman" in item && formatToman(item.priceToman, locale)}</span>
          <span className="ms-auto text-sm">{left ? t("remaining", { count: formatNumber(left, locale) }) : t("full")}</span>
        </label>;
      })}
    </fieldset>
  );
  const hint = (name: keyof EntryForm) => errors[name] && <span className="text-sm text-destructive">{t("invalid")}</span>;
  const text = (name: "firstName" | "lastName" | "phone" | "nationalId" | "fideId" | "ratingClassical" | "ratingRapid" | "ratingBlitz" | "clubs" | "federationCode", autoComplete?: string) => {
    const required = ["firstName", "lastName", "phone", "nationalId"].includes(name);
    return <label key={name} className="field-label">{name === "phone" ? t("phone") : p(name)}{required && " *"}
      <input className="field min-h-11" type={name === "phone" ? "tel" : "text"} autoComplete={autoComplete} required={required} aria-invalid={!!errors[name]} {...register(name)} />
      {hint(name)}
    </label>;
  };
  const submit = handleSubmit(async input => {
    setFailure("");
    try {
      const response = await reserveAction(input);
      if ("registrationId" in response) {
        router.push(`/${locale}/pay/${response.registrationId}`);
      } else if ("availability" in response) {
        setAvailability(response.availability);
        setFailure("full");
      } else {
        setFailure("reason" in response && response.reason ? t(`reason.${response.reason}`) : t("failed"));
      }
    } catch { setFailure(t("failed")); }
  });
  return <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col" onChange={() => setFailure("")}>
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 md:p-6">
      {choices("sectionId")}
      <p className="text-sm text-muted-foreground">{t("snapshot")}</p>
      {incomplete && <aside className="rounded-lg bg-soft px-3 text-sm">{t("incomplete")} <Link href="/profile" className="inline-flex min-h-11 items-center font-bold text-primary underline">{p("title")}</Link></aside>}
      <div className="grid gap-4 md:grid-cols-2">
        {text("firstName", "given-name")}{text("lastName", "family-name")}
        <div><label className="field-label" htmlFor="entry-birth">{p("birthDate")} *</label>
          <DatePickerField id="entry-birth" value={birthDate ?? ""} onChange={date => setValue("birthDate", date, { shouldDirty: true, shouldValidate: true })} calendar={calendar} locale={locale} today={today} minIso="1900-01-01" maxIso={today} invalid={!!errors.birthDate} />
          {hint("birthDate")}
        </div>
        <label className="field-label">{p("gender")} *
          <select className="field min-h-11" required {...register("gender")}><option value="">—</option><option value="MALE">{p("genderMale")}</option><option value="FEMALE">{p("genderFemale")}</option></select>{hint("gender")}
        </label>
        {text("phone", "tel")}
        {needsId && text("nationalId", "off")}
        {needsId && <label className="flex min-h-11 items-center gap-3 md:col-span-2"><input type="checkbox" required {...register("nationalIdConsent")} />{t("consent")} {hint("nationalIdConsent")}</label>}
        {text("fideId")}{text("ratingClassical")}{text("ratingRapid")}{text("ratingBlitz")}
        <label className="field-label">{p("province")}
          <select className="field min-h-11" {...register("provinceId", { onChange: () => setValue("cityId", "", { shouldDirty: true }) })}>
            <option value="">{p("chooseProvince")}</option>
            {provinces.map(item => <option key={item.id} value={item.id}>{localizedText(locale, item.nameFa, item.nameEn)}</option>)}
          </select>{hint("provinceId")}
        </label>
        <label className="field-label">{p("city")}
          <select className="field min-h-11" disabled={!values.provinceId} {...register("cityId")}>
            <option value="">{p("chooseCity")}</option>
            {cities.map(item => <option key={item.id} value={item.id}>{localizedText(locale, item.nameFa, item.nameEn)}</option>)}
          </select>{hint("cityId")}
        </label>
        {text("clubs")}{text("federationCode")}
      </div>
      {!!tournament.dorms.length && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" {...register("accommodation")} />{t("accommodation")}</label>}
      {accommodation && choices("dormTypeId")}
    </div>
    <footer className="sticky bottom-0 max-h-[50dvh] space-y-2 overflow-y-auto border-t bg-card p-4 text-sm" aria-live="polite">
      {failure === "full" ? <FullNotice organizer={tournament.organizer} /> : (failure || error) && <p role="alert" className="text-destructive">{failure || error}</p>}
      {Object.keys(errors).length > 0 && <p role="alert">{t("invalid")}</p>}
      {quote && <div className="flex flex-wrap justify-between gap-2">
        <span>{t("fee")}: {formatToman(quote.entryFee, locale)}</span>
        {dormTypeId && <span>{t("dormTypeId")}: {formatToman(quote.dormFee, locale)}</span>}
        <strong>{t("total")}: {formatToman(quote.total, locale)}</strong>
      </div>}
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <p>{t("hold")}</p>
        <button className={button} disabled={!quote || blocked || isSubmitting || (needsId && !values.nationalIdConsent)}>{t("continue")}</button>
      </div>
    </footer>
  </form>;
}
