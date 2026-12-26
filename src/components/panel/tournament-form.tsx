"use client";

import { useState } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch, type Control, type Path } from "react-hook-form";
import { DatePickerField } from "@/components/date-picker";
import { useToast } from "@/components/toast";
import { FieldError } from "@/components/profile/field-error";
import type { Calendar } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/routing";
import { PROFILE_FIELD_KEYS, type ProvinceOption } from "@/modules/profiles/queries";
import { tournamentFormToInput, type TournamentFormValues } from "@/modules/panel/form-values";
import { tournamentInputSchema, validateForPublish } from "@/modules/panel/schemas";
import { ConfirmButton } from "./confirm-button";
import { panelFetch, panelJsonInit, type PanelApiIssue } from "./panel-api";
import { TournamentFiles, type PanelFile } from "./tournament-files";

type TournamentFormProps = {
  tournamentId: string | null;
  status: "DRAFT" | "PUBLISHED" | "CANCELED" | null;
  initial: TournamentFormValues;
  provinces: ProvinceOption[];
  calendar: Calendar;
  locale: Locale;
  today: string;
  initialFiles: PanelFile[];
};

const KNOWN_ERROR_CODES = new Set([
  "unauthorized", "forbidden", "notFound", "validation", "required", "invalidDateTime", "chessResultsHost",
  "sectionsRequired", "defaultFeeRuleRequired", "multipleDefaultFeeRules", "defaultFeeRuleHasConditions",
  "registrationWindowInvalid", "datesOutOfOrder", "ratingRangeInvalid", "ageRangeInvalid",
  "capacityBelowReserved", "sectionHasRegistrations", "feeRuleInUse", "dormCapacityBelowReserved",
  "hasConfirmedRegistrations", "alreadyCanceled", "tournamentCanceled",
]);

function SectionShell({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-xl border bg-card shadow-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 py-3 text-base font-bold marker:hidden sm:px-5 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown size={19} className="text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 border-t px-4 py-4 sm:px-5">{children}</div>
    </details>
  );
}

function TextField({
  id, label, errorId, error, ...props
}: {
  id: string; label: string; errorId: string; error?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <input id={id} aria-invalid={error ? "true" : undefined} aria-describedby={error ? errorId : undefined} className="field" {...props} />
      <FieldError id={errorId} message={error} />
    </div>
  );
}

function DateTimeFields({
  name, label, control, calendar, locale, today, error,
}: {
  name: "startsAt" | "endsAt" | "registrationOpensAt" | "registrationClosesAt";
  label: string;
  control: Control<TournamentFormValues>;
  calendar: Calendar;
  locale: Locale;
  today: string;
  error?: string;
}) {
  const t = useTranslations("panel");
  return (
    <fieldset className="min-w-0">
      <legend className="field-label">{label}</legend>
      <div className="grid grid-cols-[1fr_8.5rem] gap-2">
        <div>
          <span className="sr-only">{t("form.date")}</span>
          <Controller
            control={control}
            name={`${name}.date` as Path<TournamentFormValues>}
            render={({ field }) => (
              <DatePickerField
                id={`${name}-date`}
                value={String(field.value ?? "")}
                onChange={field.onChange}
                calendar={calendar}
                locale={locale}
                today={today}
                minIso="2020-01-01"
                maxIso="2035-12-31"
                invalid={Boolean(error)}
              />
            )}
          />
        </div>
        <div>
          <span className="sr-only">{t("form.time")}</span>
          <Controller
            control={control}
            name={`${name}.time` as Path<TournamentFormValues>}
            render={({ field }) => (
              <input
                id={`${name}-time`}
                type="time"
                dir="ltr"
                className="field"
                aria-label={label}
                value={String(field.value ?? "")}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                name={field.name}
              />
            )}
          />
        </div>
      </div>
      <FieldError id={`${name}-error`} message={error} />
    </fieldset>
  );
}

export function TournamentForm({ tournamentId, status, initial, provinces, calendar, locale, today, initialFiles }: TournamentFormProps) {
  const t = useTranslations("panel");
  const tErrors = useTranslations("panel");
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<"draft" | "publish" | "status" | null>(null);

  const form = useForm<TournamentFormValues>({
    defaultValues: initial,
    mode: "onSubmit",
  });
  const { register, control, setError, setValue, getValues, formState: { errors } } = form;

  const sectionsField = useFieldArray({ control, name: "sections" });
  const dormsField = useFieldArray({ control, name: "dorms" });
  const resultsField = useFieldArray({ control, name: "results" });

  const watchedProvinceId = useWatch({ control, name: "provinceId" });
  const watchedCityId = useWatch({ control, name: "cityId" });
  const cities = provinces.find((p) => p.id === watchedProvinceId)?.cities ?? [];

  function errorText(code: string | undefined): string | undefined {
    if (!code) return undefined;
    return KNOWN_ERROR_CODES.has(code) ? tErrors(`errors.${code}` as "errors.validation") : tErrors("errors.validation");
  }

  function mapIssuePath(path: string[]): string | null {
    if (path.length === 0) return null;
    const head = path[0];
    const dateHeads = ["startsAt", "endsAt", "registrationOpensAt", "registrationClosesAt"];
    if (dateHeads.includes(head)) return `${head}.date`;
    return path.join(".");
  }

  function applyIssues(issues: PanelApiIssue[] | undefined, fallbackCode: string) {
    if (issues && issues.length > 0) {
      for (const issue of issues) {
        const mapped = mapIssuePath(issue.path);
        if (mapped) {
          setError(mapped as Path<TournamentFormValues>, { type: "server", message: errorText(issue.code) ?? errorText(fallbackCode) });
        }
      }
      toast({ tone: "error", title: errorText(fallbackCode) ?? t("saveFailed") });
      return;
    }
    toast({ tone: "error", title: errorText(fallbackCode) ?? t("saveFailed") });
  }

  async function submit(action: "draft" | "publish") {
    const values = getValues();
    const input = tournamentFormToInput(values);

    const parsed = tournamentInputSchema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const mapped = mapIssuePath(issue.path.map(String));
        if (mapped) setError(mapped as Path<TournamentFormValues>, { type: "validate", message: errorText(issue.message) ?? errorText("validation") });
      }
      toast({ tone: "error", title: t("errors.validation") });
      return;
    }
    if (action === "publish") {
      const issues = validateForPublish(parsed.data);
      if (issues.length > 0) {
        for (const issue of issues) {
          const mapped = mapIssuePath(issue.path.split("."));
          if (mapped) setError(mapped as Path<TournamentFormValues>, { type: "validate", message: errorText(issue.code) });
        }
        toast({ tone: "error", title: t("errors.validation") });
        return;
      }
    }

    setBusy(action);
    const result = tournamentId
      ? await panelFetch(`/api/panel/tournaments/${tournamentId}`, panelJsonInit("PATCH", { action, tournament: parsed.data }))
      : await panelFetch("/api/panel/tournaments", panelJsonInit("POST", { action, tournament: parsed.data }));
    setBusy(null);

    if (!result.ok) {
      applyIssues(result.issues, result.error ?? "validation");
      return;
    }
    toast({ tone: "success", title: action === "publish" ? t("form.published") : t("form.savedDraft") });
    const created = result.body.tournament as { id?: string } | undefined;
    if (!tournamentId && created?.id) {
      router.push(`/panel/organizer/tournaments/${created.id}/edit`);
    } else {
      router.refresh();
    }
  }

  async function changeStatus(action: "publish" | "unpublish" | "cancel") {
    if (!tournamentId) return;
    setBusy("status");
    const result = await panelFetch(`/api/panel/tournaments/${tournamentId}/status`, panelJsonInit("POST", { action }));
    setBusy(null);
    if (!result.ok) {
      applyIssues(result.issues, result.error ?? "validation");
      return;
    }
    toast({ tone: "success", title: t("form.statusChanged") });
    router.refresh();
  }

  const err = (name: string) => {
    const parts = name.split(".");
    let node: unknown = errors;
    for (const part of parts) {
      if (node && typeof node === "object") node = (node as Record<string, unknown>)[part];
      else return undefined;
    }
    const message = (node as { message?: unknown } | undefined)?.message;
    return typeof message === "string" ? message : undefined;
  };

  return (
    <form
      className="min-w-0 space-y-5"
      onSubmit={(event) => event.preventDefault()}
      noValidate
    >
      <SectionShell title={t("form.basics")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="titleFa" label={t("form.titleFa")} errorId="titleFa-error" error={err("titleFa")} {...register("titleFa")} />
          <TextField id="titleEn" label={t("form.titleEn")} errorId="titleEn-error" error={err("titleEn")} {...register("titleEn")} dir="ltr" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="descriptionFa" className="field-label">{t("form.descriptionFa")}</label>
            <textarea id="descriptionFa" className="field min-h-28" rows={4} {...register("descriptionFa")} aria-invalid={err("descriptionFa") ? "true" : undefined} aria-describedby={err("descriptionFa") ? "descriptionFa-error" : undefined} />
            <FieldError id="descriptionFa-error" message={err("descriptionFa")} />
          </div>
          <div>
            <label htmlFor="descriptionEn" className="field-label">{t("form.descriptionEn")}</label>
            <textarea id="descriptionEn" dir="ltr" className="field min-h-28" rows={4} {...register("descriptionEn")} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="mode" className="field-label">{t("form.mode")}</label>
            <select id="mode" className="field" {...register("mode")}>
              <option value="ONLINE">{t("form.modeOnline")}</option>
              <option value="IN_PERSON">{t("form.modeInPerson")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="timeControl" className="field-label">{t("form.timeControl")}</label>
            <select id="timeControl" className="field" {...register("timeControl")}>
              <option value="CLASSICAL">{t("form.tcClassical")}</option>
              <option value="RAPID">{t("form.tcRapid")}</option>
              <option value="BLITZ">{t("form.tcBlitz")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="provinceId" className="field-label">{t("form.province")}</label>
            <select
              id="provinceId"
              className="field"
              value={watchedProvinceId ?? ""}
              onChange={(event) => {
                setValue("provinceId", event.target.value, { shouldDirty: true });
                setValue("cityId", "", { shouldDirty: true });
              }}
            >
              <option value="">—</option>
              {provinces.map((province) => (
                <option key={province.id} value={province.id}>
                  {locale === "fa" ? province.nameFa : province.nameEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cityId" className="field-label">{t("form.city")}</label>
            <select id="cityId" className="field" value={watchedCityId ?? ""} onChange={(event) => setValue("cityId", event.target.value, { shouldDirty: true })} disabled={!watchedProvinceId}>
              <option value="">—</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {locale === "fa" ? city.nameFa : city.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        <TextField id="venueText" label={t("form.venue")} errorId="venueText-error" error={err("venueText")} {...register("venueText")} />

        <div className="grid gap-4 md:grid-cols-2">
          {(["startsAt", "endsAt", "registrationOpensAt", "registrationClosesAt"] as const).map((name) => (
            <DateTimeFields
              key={name}
              name={name}
              label={t(`form.${name}` as "form.startsAt")}
              control={control}
              calendar={calendar}
              locale={locale}
              today={today}
              error={err(`${name}.date`) ?? err(name)}
            />
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <TextField id="chessResultsUrl" label={t("form.chessResultsUrl")} errorId="chessResultsUrl-error" error={err("chessResultsUrl")} {...register("chessResultsUrl")} dir="ltr" />
            <p className="mt-1 text-xs text-muted-foreground">{t("form.chessResultsHint")}</p>
          </div>
          <fieldset>
            <legend className="field-label">{t("form.requiredFields")}</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {PROFILE_FIELD_KEYS.map((field) => (
                <label key={field} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" value={field} className="size-5" {...register("requiredFields")} />
                  {t(`form.requiredFieldLabels.${field}` as "form.requiredFieldLabels.firstName")}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold">
            <input type="checkbox" className="size-5" {...register("womenOnly")} />
            {t("form.womenOnly")}
          </label>
          <TextField id="seniorsMinAge" label={t("form.seniorsMinAge")} errorId="seniorsMinAge-error" error={err("seniorsMinAge")} inputMode="numeric" {...register("seniorsMinAge")} />
          <TextField id="t-maxAge" label={t("form.maxAge")} errorId="t-maxAge-error" error={err("maxAge")} inputMode="numeric" {...register("maxAge")} />
          <TextField id="ratingMin" label={t("form.ratingMin")} errorId="ratingMin-error" error={err("ratingMin")} inputMode="numeric" {...register("ratingMin")} />
          <TextField id="ratingMax" label={t("form.ratingMax")} errorId="ratingMax-error" error={err("ratingMax")} inputMode="numeric" {...register("ratingMax")} />
        </div>
      </SectionShell>

      <SectionShell title={t("form.sections")}>
        <div className="space-y-5">
          {sectionsField.fields.map((sectionField, sectionIndex) => (
            <SectionCard
              key={sectionField.id}
              sectionIndex={sectionIndex}
              control={control}
              register={register}
              err={err}
              onRemove={() => sectionsField.remove(sectionIndex)}
              onMakeDefault={(ruleIndex) => {
                const rules = getValues(`sections.${sectionIndex}.feeRules`).map((rule, index) => ({ ...rule, isDefault: index === ruleIndex }));
                setValue(`sections.${sectionIndex}.feeRules`, rules, { shouldDirty: true });
              }}
            />
          ))}
          <button
            type="button"
            className="action-outline"
            onClick={() =>
              sectionsField.append({
                nameFa: "", nameEn: "", capacity: "50", womenOnly: false, seniorsMinAge: "", maxAge: "", ratingMin: "", ratingMax: "",
                feeRules: [{ labelFa: "", labelEn: "", amountToman: "", hostCityOnly: false, gender: "", minAge: "", maxAge: "", isDefault: true }],
              })
            }
          >
            <Plus size={17} aria-hidden /> {t("form.addSection")}
          </button>
          <FieldError id="sections-error" message={err("sections")} />
        </div>
      </SectionShell>

      <SectionShell title={t("form.dorms")}>
        <div className="space-y-4">
          {dormsField.fields.map((dormField, dormIndex) => (
            <div key={dormField.id} className="grid gap-3 rounded-lg border bg-background p-3 sm:grid-cols-2 lg:grid-cols-5">
              <TextField id={`dorm-nameFa-${dormIndex}`} label={t("form.dormNameFa")} errorId={`dorm-nameFa-error-${dormIndex}`} error={err(`dorms.${dormIndex}.nameFa`)} {...register(`dorms.${dormIndex}.nameFa`)} />
              <TextField id={`dorm-nameEn-${dormIndex}`} label={t("form.dormNameEn")} errorId={`dorm-nameEn-error-${dormIndex}`} {...register(`dorms.${dormIndex}.nameEn`)} dir="ltr" />
              <TextField id={`dorm-price-${dormIndex}`} label={t("form.dormPrice")} errorId={`dorm-price-error-${dormIndex}`} error={err(`dorms.${dormIndex}.priceToman`)} inputMode="numeric" {...register(`dorms.${dormIndex}.priceToman`)} />
              <TextField id={`dorm-cap-${dormIndex}`} label={t("form.capacity")} errorId={`dorm-cap-error-${dormIndex}`} error={err(`dorms.${dormIndex}.capacity`)} inputMode="numeric" {...register(`dorms.${dormIndex}.capacity`)} />
              <div className="flex items-end gap-2">
                <TextField id={`dorm-desc-${dormIndex}`} label={t("form.dormDescription")} errorId={`dorm-desc-error-${dormIndex}`} {...register(`dorms.${dormIndex}.descriptionFa`)} />
                <button type="button" className="action-outline shrink-0" onClick={() => dormsField.remove(dormIndex)}>
                  <Minus size={16} aria-hidden /> {t("form.remove")}
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="action-outline" onClick={() => dormsField.append({ nameFa: "", nameEn: "", priceToman: "", capacity: "", descriptionFa: "" })}>
            <Plus size={17} aria-hidden /> {t("form.addDorm")}
          </button>
        </div>
      </SectionShell>

      <SectionShell title={t("form.files")}>
        <TournamentFiles tournamentId={tournamentId} initialFiles={initialFiles} />
      </SectionShell>

      <SectionShell title={t("form.results")} defaultOpen={false}>
        <div className="space-y-3">
          {resultsField.fields.map((resultField, resultIndex) => (
            <div key={resultField.id} className="grid gap-3 sm:grid-cols-[7rem_1fr_8rem_auto] sm:items-end">
              <TextField id={`result-rank-${resultIndex}`} label={t("form.rank")} errorId={`result-rank-error-${resultIndex}`} inputMode="numeric" {...register(`results.${resultIndex}.rank`)} />
              <TextField id={`result-name-${resultIndex}`} label={t("form.playerName")} errorId={`result-name-error-${resultIndex}`} error={err(`results.${resultIndex}.playerName`)} {...register(`results.${resultIndex}.playerName`)} />
              <TextField id={`result-score-${resultIndex}`} label={t("form.score")} errorId={`result-score-error-${resultIndex}`} inputMode="decimal" {...register(`results.${resultIndex}.score`)} />
              <button type="button" className="action-outline" onClick={() => resultsField.remove(resultIndex)}>
                <Minus size={16} aria-hidden /> {t("form.remove")}
              </button>
            </div>
          ))}
          <button type="button" className="action-outline" onClick={() => resultsField.append({ rank: String(resultsField.fields.length + 1), playerName: "", score: "" })}>
            <Plus size={17} aria-hidden /> {t("form.addResult")}
          </button>
        </div>
      </SectionShell>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-4 shadow-sm">
        <button type="button" className="action-outline" disabled={busy !== null} onClick={() => submit("draft")}>
          {busy === "draft" ? t("saving") : t("form.saveDraft")}
        </button>
        <button type="button" className="action" disabled={busy !== null} onClick={() => submit("publish")}>
          {busy === "publish" ? t("saving") : t("form.publish")}
        </button>
        <span className="me-auto" />
        {tournamentId && status === "PUBLISHED" && (
          <ConfirmButton label={t("form.unpublish")} message={t("form.cancelTournamentConfirm")} onConfirm={() => changeStatus("unpublish")} />
        )}
        {tournamentId && status !== "CANCELED" && (
          <ConfirmButton
            label={t("form.cancelTournament")}
            message={t("form.cancelTournamentConfirm")}
            className="text-red-700 dark:text-red-400"
            onConfirm={() => changeStatus("cancel")}
          />
        )}
      </div>
    </form>
  );
}

function SectionCard({
  sectionIndex, control, register, err, onRemove, onMakeDefault,
}: {
  sectionIndex: number;
  control: Control<TournamentFormValues>;
  register: ReturnType<typeof useForm<TournamentFormValues>>["register"];
  err: (name: string) => string | undefined;
  onRemove: () => void;
  onMakeDefault: (ruleIndex: number) => void;
}) {
  const t = useTranslations("panel");
  const feeRulesField = useFieldArray({ control, name: `sections.${sectionIndex}.feeRules` });
  const watchedRules = useWatch({ control, name: `sections.${sectionIndex}.feeRules` });
  const base = `sections.${sectionIndex}` as const;

  function moveRule(from: number, to: number) {
    if (to < 0 || to >= feeRulesField.fields.length) return;
    feeRulesField.swap(from, to);
  }

  return (
    <div className="space-y-4 rounded-lg border bg-background p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TextField id={`section-nameFa-${sectionIndex}`} label={t("form.sectionNameFa")} errorId={`section-nameFa-error-${sectionIndex}`} error={err(`${base}.nameFa`)} {...register(`${base}.nameFa`)} />
        <TextField id={`section-nameEn-${sectionIndex}`} label={t("form.sectionNameEn")} errorId={`section-nameEn-error-${sectionIndex}`} {...register(`${base}.nameEn`)} dir="ltr" />
        <TextField id={`section-cap-${sectionIndex}`} label={t("form.capacity")} errorId={`section-cap-error-${sectionIndex}`} error={err(`${base}.capacity`)} inputMode="numeric" {...register(`${base}.capacity`)} />
        <div className="flex items-end justify-between gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold">
            <input type="checkbox" className="size-5" {...register(`${base}.womenOnly`)} />
            {t("form.womenOnly")}
          </label>
          <button type="button" className="action-outline shrink-0" onClick={onRemove}>
            <Minus size={16} aria-hidden /> {t("form.remove")}
          </button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TextField id={`section-seniors-${sectionIndex}`} label={t("form.seniorsMinAge")} errorId={`section-seniors-error-${sectionIndex}`} inputMode="numeric" {...register(`${base}.seniorsMinAge`)} />
        <TextField id={`section-maxAge-${sectionIndex}`} label={t("form.maxAge")} errorId={`section-maxAge-error-${sectionIndex}`} inputMode="numeric" {...register(`${base}.maxAge`)} />
        <TextField id={`section-ratingMin-${sectionIndex}`} label={t("form.ratingMin")} errorId={`section-ratingMin-error-${sectionIndex}`} inputMode="numeric" {...register(`${base}.ratingMin`)} />
        <TextField id={`section-ratingMax-${sectionIndex}`} label={t("form.ratingMax")} errorId={`section-ratingMax-error-${sectionIndex}`} inputMode="numeric" {...register(`${base}.ratingMax`)} />
      </div>

      <div>
        <h4 className="mb-2 text-sm font-bold">{t("form.fees")}</h4>
        <div className="space-y-3">
          {feeRulesField.fields.map((ruleField, ruleIndex) => (
            <div key={ruleField.id} className="space-y-3 rounded-md border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold">
                  <input
                    type="radio"
                    name={`default-fee-${sectionIndex}`}
                    className="size-5"
                    checked={Boolean(watchedRules?.[ruleIndex]?.isDefault)}
                    onChange={() => onMakeDefault(ruleIndex)}
                  />
                  {t("form.isDefault")}
                </label>
                <span className="me-auto" />
                <button type="button" className="action-outline min-h-11 px-2 text-xs" disabled={ruleIndex === 0} onClick={() => moveRule(ruleIndex, ruleIndex - 1)}>
                  {t("form.moveUp")}
                </button>
                <button type="button" className="action-outline min-h-11 px-2 text-xs" disabled={ruleIndex === feeRulesField.fields.length - 1} onClick={() => moveRule(ruleIndex, ruleIndex + 1)}>
                  {t("form.moveDown")}
                </button>
                <button type="button" className="action-outline min-h-11 px-2 text-xs" onClick={() => feeRulesField.remove(ruleIndex)}>
                  <Minus size={15} aria-hidden /> {t("form.remove")}
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <TextField id={`fee-labelFa-${sectionIndex}-${ruleIndex}`} label={t("form.feeLabelFa")} errorId={`fee-labelFa-error-${sectionIndex}-${ruleIndex}`} error={err(`${base}.feeRules.${ruleIndex}.labelFa`)} {...register(`${base}.feeRules.${ruleIndex}.labelFa`)} />
                <TextField id={`fee-labelEn-${sectionIndex}-${ruleIndex}`} label={t("form.feeLabelEn")} errorId={`fee-labelEn-error-${sectionIndex}-${ruleIndex}`} {...register(`${base}.feeRules.${ruleIndex}.labelEn`)} dir="ltr" />
                <TextField id={`fee-amount-${sectionIndex}-${ruleIndex}`} label={t("form.feeAmount")} errorId={`fee-amount-error-${sectionIndex}-${ruleIndex}`} error={err(`${base}.feeRules.${ruleIndex}.amountToman`)} inputMode="numeric" {...register(`${base}.feeRules.${ruleIndex}.amountToman`)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold">
                  <input type="checkbox" className="size-5" {...register(`${base}.feeRules.${ruleIndex}.hostCityOnly`)} />
                  {t("form.hostCityOnly")}
                </label>
                <div>
                  <label htmlFor={`fee-gender-${sectionIndex}-${ruleIndex}`} className="field-label">{t("form.gender")}</label>
                  <select id={`fee-gender-${sectionIndex}-${ruleIndex}`} className="field" {...register(`${base}.feeRules.${ruleIndex}.gender`)}>
                    <option value="">{t("form.genderAny")}</option>
                    <option value="MALE">{t("form.genderMale")}</option>
                    <option value="FEMALE">{t("form.genderFemale")}</option>
                  </select>
                </div>
                <TextField id={`fee-minAge-${sectionIndex}-${ruleIndex}`} label={t("form.minAge")} errorId={`fee-minAge-error-${sectionIndex}-${ruleIndex}`} inputMode="numeric" {...register(`${base}.feeRules.${ruleIndex}.minAge`)} />
                <TextField id={`fee-maxAge-${sectionIndex}-${ruleIndex}`} label={t("form.maxAge")} errorId={`fee-maxAge-error-${sectionIndex}-${ruleIndex}`} inputMode="numeric" {...register(`${base}.feeRules.${ruleIndex}.maxAge`)} />
              </div>
            </div>
          ))}
          <button
            type="button"
            className="action-outline"
            onClick={() => feeRulesField.append({ labelFa: "", labelEn: "", amountToman: "", hostCityOnly: false, gender: "", minAge: "", maxAge: "", isDefault: false })}
          >
            <Plus size={16} aria-hidden /> {t("form.addFeeRule")}
          </button>
          <FieldError id={`fee-rules-error-${sectionIndex}`} message={err(`${base}.feeRules`)} />
        </div>
      </div>
    </div>
  );
}
