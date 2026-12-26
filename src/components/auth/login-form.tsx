"use client";

import { LogIn } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { navigateFullPage } from "@/lib/navigation";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { safeValidationCode } from "@/lib/validation-codes";
import { loginSchema } from "@/modules/auth/schemas";

type LoginFields = { username: string; password: string };

type ApiResponse = {
  error?: string;
  redirect?: string;
  issues?: { path: string[]; code: string }[];
};

export function LoginForm({ next, locale }: { next?: string; locale: Locale }) {
  const t = useTranslations("auth");
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFields>({ defaultValues: { username: "", password: "" } });

  async function onSubmit(values: LoginFields) {
    setServerError(null);
    const parsed = loginSchema.safeParse({ ...values, next: next ?? null, locale });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "username" || field === "password") {
          setError(field, { type: "validate", message: t(`validation.${safeValidationCode(issue.message)}`) });
        }
      }
      return;
    }

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const body = (await response.json().catch(() => null)) as ApiResponse | null;

      if (response.ok && body?.redirect) {
        navigateFullPage(body.redirect);
        return;
      }
      if (response.status === 400 && body?.issues?.length) {
        let matched = false;
        for (const issue of body.issues) {
          const field = issue.path[0];
          if (field === "username" || field === "password") {
            matched = true;
            setError(field, { type: "server", message: t(`validation.${safeValidationCode(issue.code)}`) });
          }
        }
        if (!matched) setServerError(t("genericError"));
        return;
      }
      if (response.status === 401) {
        setServerError(t("invalidCredentials"));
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

  return (
    <Card className="w-full max-w-md gap-6 py-8 shadow-[0_8px_32px_#10251a08]">
      <CardHeader className="gap-2 text-center">
        <div className="mb-1 grid size-14 place-items-center rounded-xl bg-soft text-primary">
          <LogIn size={28} strokeWidth={1.8} className="rtl:-scale-x-100" aria-hidden />
        </div>
        <CardTitle className="text-2xl">{t("loginTitle")}</CardTitle>
        <CardDescription>{t("loginSubtitle")}</CardDescription>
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
            <label htmlFor="login-username" className="field-label">
              {t("username")}
            </label>
            <input
              id="login-username"
              type="text"
              dir="ltr"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              className="field text-start"
              aria-invalid={errors.username ? "true" : undefined}
              aria-describedby={errors.username ? "login-username-error" : undefined}
              {...register("username")}
            />
            {errors.username && (
              <p id="login-username-error" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                {errors.username.message}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="login-password" className="field-label">
              {t("password")}
            </label>
            <input
              id="login-password"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              className="field text-start"
              aria-invalid={errors.password ? "true" : undefined}
              aria-describedby={errors.password ? "login-password-error" : undefined}
              {...register("password")}
            />
            {errors.password && (
              <p id="login-password-error" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                {errors.password.message}
              </p>
            )}
          </div>

          <div className="flex justify-end">
            <Link href="/forgot-password" className="inline-flex min-h-11 items-center text-sm text-primary hover:underline">
              {t("forgotPassword")}
            </Link>
          </div>

          <button type="submit" className="action w-full" disabled={isSubmitting}>
            {isSubmitting ? t("submittingLogin") : t("submitLogin")}
          </button>

          <p className="text-center text-sm text-muted-foreground">
            {t("noAccount")}{" "}
            <Link href="/signup" className="inline-flex min-h-11 items-center font-bold text-primary hover:underline">
              {t("signup")}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
