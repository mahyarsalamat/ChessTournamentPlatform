"use client";

import { Mail, Smartphone, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Locale } from "@/lib/i18n/routing";
import { navigateFullPage } from "@/lib/navigation";
import { safeValidationCode } from "@/lib/validation-codes";
import { signupStartSchema } from "@/modules/auth/schemas";

type ContactMethod = "phone" | "email";
type StartFields = { value: string };
type ApiResponse = {
  error?: string;
  issues?: { path: string[]; code: string }[];
};

export function SignupStartForm({ locale, expired = false }: { locale: Locale; expired?: boolean }) {
  const t = useTranslations("auth");
  const [method, setMethod] = useState<ContactMethod>("phone");
  const [serverError, setServerError] = useState<string | null>(expired ? t("sessionExpired") : null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<StartFields>({ defaultValues: { value: "" } });

  function swapMethod() {
    setMethod((current) => (current === "phone" ? "email" : "phone"));
    reset({ value: "" });
    setServerError(null);
  }

  async function onSubmit(values: StartFields) {
    setServerError(null);
    const parsed = signupStartSchema.safeParse({ method, value: values.value });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError("value", { type: "validate", message: t(`validation.${safeValidationCode(issue?.message)}`) });
      return;
    }

    try {
      const response = await fetch("/api/auth/signup/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const body = (await response.json().catch(() => null)) as ApiResponse | null;

      if (response.ok) {
        navigateFullPage(`/${locale}/signup/account`);
        return;
      }
      if (response.status === 400 && body?.issues?.length) {
        const issue = body.issues[0];
        setError("value", { type: "server", message: t(`validation.${safeValidationCode(issue?.code)}`) });
        return;
      }
      if (response.status === 429) {
        setServerError(t("rateLimited"));
        return;
      }
      setServerError(t("genericError"));
    } catch {
      setServerError(t("genericError"));
    }
  }

  const isPhone = method === "phone";

  return (
    <Card className="w-full max-w-md gap-6 py-8 shadow-[0_8px_32px_#10251a08]">
      <CardHeader className="gap-2 text-center">
        <div className="mb-1 grid size-14 place-items-center rounded-xl bg-soft text-primary">
          <UserPlus size={28} strokeWidth={1.8} aria-hidden />
        </div>
        <p className="text-xs font-bold text-primary">{t("signupStep", { step: 1, total: 2 })}</p>
        <CardTitle className="text-2xl">{t("signupTitle")}</CardTitle>
        <CardDescription>{t("signupSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
          {serverError && (
            <p
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200"
            >
              {serverError}
            </p>
          )}

          <div>
            <label htmlFor="signup-contact" className="field-label">
              {isPhone ? t("phoneLabel") : t("emailLabel")}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-muted-foreground" aria-hidden>
                {isPhone ? <Smartphone size={18} /> : <Mail size={18} />}
              </span>
              <input
                key={method}
                id="signup-contact"
                type={isPhone ? "tel" : "email"}
                dir="ltr"
                inputMode={isPhone ? "tel" : "email"}
                autoComplete={isPhone ? "tel" : "email"}
                autoCapitalize="none"
                spellCheck={false}
                placeholder={isPhone ? t("phonePlaceholder") : t("emailPlaceholder")}
                className="field ps-10 text-start"
                aria-invalid={errors.value ? "true" : undefined}
                aria-describedby={errors.value ? "signup-contact-error" : "signup-contact-hint"}
                {...register("value")}
              />
            </div>
            {errors.value ? (
              <p id="signup-contact-error" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                {errors.value.message}
              </p>
            ) : (
              <p id="signup-contact-hint" className="mt-1.5 text-sm text-muted-foreground">
                {isPhone ? t("phoneHint") : t("emailHint")}
              </p>
            )}
            <button
              type="button"
              onClick={swapMethod}
              className="mt-1 inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline"
            >
              {isPhone ? t("useEmailInstead") : t("usePhoneInstead")}
            </button>
          </div>

          <button type="submit" className="action w-full" disabled={isSubmitting}>
            {isSubmitting ? t("continuing") : t("continue")}
          </button>

          <p className="text-center text-sm text-muted-foreground">
            {t("haveAccount")}{" "}
            <a href={`/${locale}/login`} className="inline-flex min-h-11 items-center font-bold text-primary hover:underline">
              {t("login")}
            </a>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
