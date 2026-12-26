import { z } from "zod";
import { isCommonPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password";
import { normalizeIranianMobile, normalizeEmail } from "./phone";
import { normalizeUsername, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "./username";

/**
 * Validation messages in this module are stable message codes, not prose.
 * The client translates each code with next-intl; the server returns the same codes.
 */

export const phoneInputSchema = z
  .string()
  .transform((value) => normalizeIranianMobile(value) ?? "")
  .pipe(z.string().regex(/^09\d{9}$/, "phoneInvalid"));

export const emailInputSchema = z
  .string()
  .transform(normalizeEmail)
  .pipe(z.email("emailInvalid"))
  .pipe(z.string().max(254, "emailInvalid"));

export const signupStartSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("phone"), value: phoneInputSchema }),
  z.object({ method: z.literal("email"), value: emailInputSchema }),
]);

export type SignupContact = z.output<typeof signupStartSchema>;

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .pipe(
    z
      .string()
      .min(USERNAME_MIN_LENGTH, "usernameLength")
      .max(USERNAME_MAX_LENGTH, "usernameLength")
      .regex(/^[a-z0-9_.]+$/, "usernameChars"),
  );

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, "passwordLength")
  .max(PASSWORD_MAX_LENGTH, "passwordTooLong")
  .refine((value) => !isCommonPassword(value), "passwordCommon");

export const signupAccountSchema = z
  .object({
    username: usernameSchema,
    password: passwordSchema,
    repeatPassword: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.password !== values.repeatPassword) {
      ctx.addIssue({ code: "custom", path: ["repeatPassword"], message: "passwordMismatch" });
    }
  });

export type SignupAccountInput = z.input<typeof signupAccountSchema>;
export type SignupAccountValues = z.output<typeof signupAccountSchema>;

export const loginSchema = z.object({
  username: z
    .string()
    .transform(normalizeUsername)
    .pipe(z.string().min(1, "usernameRequired").max(USERNAME_MAX_LENGTH + 20, "usernameLength")),
  password: z.string().min(1, "passwordRequired").max(PASSWORD_MAX_LENGTH, "passwordTooLong"),
  next: z.string().nullish(),
  locale: z.enum(["fa", "en"]).optional(),
});

export type LoginInput = z.input<typeof loginSchema>;
export type LoginValues = z.output<typeof loginSchema>;
