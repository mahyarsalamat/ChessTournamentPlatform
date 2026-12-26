"use client";

import { AlertCircle, CheckCircle2, CircleUserRound, LoaderCircle, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/lib/i18n/navigation";
import type { Locale } from "@/lib/i18n/routing";
import { navigateFullPage } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { safeValidationCode } from "@/lib/validation-codes";
import { passwordStrength } from "@/modules/auth/password";
import { signupAccountSchema, usernameSchema } from "@/modules/auth/schemas";
import { normalizeUsername } from "@/modules/auth/username";

type AccountFields = { username: string; password: string; repeatPassword: string };
type Availability = "idle" | "checking" | "available" | "taken" | "error" | "rate_limited";
type CheckedAvailability = Exclude<Availability, "idle" | "checking">;
type AvailabilityState = { username: string; status: CheckedAvailability };
type ApiResponse = {
  error?: string;
  issues?: { path: string[]; code: string }[];
};

export function SignupAccountForm({
  locale,
  contact,
}: {
  locale: Locale;
  contact: { method: "phone" | "email"; value: string };
}) {
  const t = useTranslations("auth");
  const [serverError, setServerError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<AvailabilityState | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AccountFields>({ defaultValues: { username: "", password: "", repeatPassword: "" } });

  const usernameValue = useWatch({ control, name: "username" });
  const passwordValue = useWatch({ control, name: "password" });
  const normalizedUsername = normalizeUsername(usernameValue ?? "");
  const usernameIsValid = usernameSchema.safeParse(usernameValue ?? "").success;
  const strength = passwordStrength(passwordValue ?? "");
  const displayAvailability: Availability = !usernameIsValid
    ? "idle"
    : availability?.username === normalizedUsername
      ? availability.status
      : "checking";

  useEffect(() => {
    if (!usernameIsValid) return;

    const controller = new AbortController();
    const requested = normalizedUsername;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/username-available?username=${encodeURIComponent(requested)}`, {
          signal: controller.signal,
        });
        if (response.status === 429) {
          setAvailability({ username: requested, status: "rate_limited" });
          return;
        }
        const body = (await response.json().catch(() => null)) as { available?: boolean } | null;
        if (!response.ok || typeof body?.available !== "boolean") {
          setAvailability({ username: requested, status: "error" });
          return;
        }
        setAvailability({ username: requested, status: body.available ? "available" : "taken" });
      } catch (error) {
        if ((error as { name?: string }).name === "AbortError") return;
        setAvailability({ username: requested, status: "error" });
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedUsername, usernameIsValid]);

  async function onSubmit(values: AccountFields) {
    setServerError(null);
    const parsed = signupAccountSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "username" || field === "password" || field === "repeatPassword") {
          setError(field, { type: "validate", message: t(`validation.${safeValidationCode(issue.message)}`) });
        }
      }
      return;
    }
    if (displayAvailability === "taken") {
      setError("username", { type: "validate", message: t("validation.usernameTaken") });
      return;
    }

    try {
      const response = await fetch("/api/auth/signup/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const body = (await response.json().catch(() => null)) as ApiResponse | null;

      if (response.ok) {
        navigateFullPage(`/${locale}/profile?welcome=1`);
        return;
      }
      if (response.status === 401) {
        navigateFullPage(`/${locale}/signup?expired=1`);
        return;
      }
      if (response.status === 409) {
        setAvailability({ username: normalizedUsername, status: "taken" });
        setError("username", { type: "server", message: t("validation.usernameTaken") });
        return;
      }
      if (response.status === 400 && body?.issues?.length) {
        for (const issue of body.issues) {
          const field = issue.path[0];
          if (field === "username" || field === "password" || field === "repeatPassword") {
            setError(field, { type: "server", message: t(`validation.${safeValidationCode(issue.code)}`) });
          }
        }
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

  const strengthLabels = [t("strength0"), t("strength1"), t("strength2"), t("strength3"), t("strength4")];
  const strengthColors: Record<number, string> = {
    1: "bg-red-500",
    2: "bg-amber-500",
    3: "bg-lime-600",
    4: "bg-primary",
  };

  const availabilityText = {
    checking: t("usernameChecking"),
    available: t("usernameAvailable"),
    taken: t("usernameTaken"),
    error: t("usernameCheckError"),
    rate_limited: t("usernameRateLimited"),
  } as const;

  return (
    <Card className="w-full max-w-md gap-6 py-8 shadow-[0_8px_32px_#10251a08]">
      <CardHeader className="gap-2 text-center">
        <div className="mb-1 grid size-14 place-items-center rounded-xl bg-soft text-primary">
          <CircleUserRound size={28} strokeWidth={1.8} aria-hidden />
        </div>
        <p className="text-xs font-bold text-primary">{t("signupStep", { step: 2, total: 2 })}</p>
        <CardTitle className="text-2xl">{t("accountStepTitle")}</CardTitle>
        <CardDescription>{t("accountStepSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-md bg-background px-3 py-2 text-sm">
          <span className="text-muted-foreground">
            {contact.method === "phone" ? t("contactPhone") : t("contactEmail")}
            {": "}
            <bdi dir="ltr" className="font-bold text-foreground">
              {contact.value}
            </bdi>
          </span>
          <Link href="/signup?change=1" className="inline-flex min-h-11 items-center font-bold text-primary hover:underline">
            {t("changeContact")}
          </Link>
        </div>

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
            <label htmlFor="signup-username" className="field-label">
              {t("username")}
            </label>
            <input
              id="signup-username"
              type="text"
              dir="ltr"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              className="field text-start"
              aria-invalid={errors.username ? "true" : undefined}
              aria-describedby="signup-username-hint signup-username-status"
              {...register("username")}
            />
            {errors.username ? (
              <p id="signup-username-status" className="mt-1.5 flex items-center gap-1.5 text-sm text-red-600 dark:text-red-400" role="alert">
                <XCircle size={16} aria-hidden />
                {errors.username.message}
              </p>
            ) : displayAvailability !== "idle" ? (
              <p
                id="signup-username-status"
                role="status"
                className={cn(
                  "mt-1.5 flex items-center gap-1.5 text-sm",
                  displayAvailability === "available" && "text-primary",
                  displayAvailability === "taken" && "text-red-600 dark:text-red-400",
                  (displayAvailability === "error" || displayAvailability === "rate_limited") &&
                    "text-amber-700 dark:text-amber-400",
                  displayAvailability === "checking" && "text-muted-foreground",
                )}
              >
                {displayAvailability === "checking" && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
                {displayAvailability === "available" && <CheckCircle2 size={16} aria-hidden />}
                {displayAvailability === "taken" && <XCircle size={16} aria-hidden />}
                {(displayAvailability === "error" || displayAvailability === "rate_limited") && (
                  <AlertCircle size={16} aria-hidden />
                )}
                {availabilityText[displayAvailability]}
              </p>
            ) : (
              <p id="signup-username-status" className="mt-1.5 text-sm text-muted-foreground">
                {t("usernameHint")}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="signup-password" className="field-label">
              {t("password")}
            </label>
            <input
              id="signup-password"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              className="field text-start"
              aria-invalid={errors.password ? "true" : undefined}
              aria-describedby="signup-password-hint signup-password-strength"
              {...register("password")}
            />
            {errors.password && (
              <p id="signup-password-error" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                {errors.password.message}
              </p>
            )}
            <div id="signup-password-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("passwordHint")}
            </div>
            <div id="signup-password-strength" className="mt-2" aria-live="polite">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{t("strengthLabel")}</span>
                <span className="font-bold">{strengthLabels[strength]}</span>
              </div>
              <div
                className="mt-1 grid grid-cols-4 gap-1"
                role="meter"
                aria-label={t("strengthLabel")}
                aria-valuemin={0}
                aria-valuemax={4}
                aria-valuenow={strength}
              >
                {[1, 2, 3, 4].map((level) => (
                  <span
                    key={level}
                    aria-hidden
                    className={cn(
                      "h-1.5 rounded-full bg-border",
                      level <= strength && strengthColors[strength],
                    )}
                  />
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t("strengthAdvisory")}</p>
            </div>
          </div>

          <div>
            <label htmlFor="signup-repeat-password" className="field-label">
              {t("repeatPassword")}
            </label>
            <input
              id="signup-repeat-password"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              className="field text-start"
              aria-invalid={errors.repeatPassword ? "true" : undefined}
              aria-describedby={errors.repeatPassword ? "signup-repeat-error" : undefined}
              {...register("repeatPassword")}
            />
            {errors.repeatPassword && (
              <p id="signup-repeat-error" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                {errors.repeatPassword.message}
              </p>
            )}
          </div>

          <button type="submit" className="action w-full" disabled={isSubmitting}>
            {isSubmitting ? t("submittingSignup") : t("submitSignup")}
          </button>

          <p className="text-center text-sm text-muted-foreground">
            {t("haveAccount")}{" "}
            <Link href="/login" className="inline-flex min-h-11 items-center font-bold text-primary hover:underline">
              {t("login")}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
