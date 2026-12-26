import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { ZodError } from "zod";
import { safeValidationCode } from "@/lib/validation-codes";
import type { ApiIssue } from "./profile-api";

function applyIssue<T extends FieldValues>(
  path: unknown,
  code: string | undefined,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
  translate: (code: string) => string,
) {
  if (typeof path !== "string") return;
  if (!(fields as readonly string[]).includes(path)) return;
  setError(path as Path<T>, { type: "validate", message: translate(safeValidationCode(code)) });
}

export function applyZodIssues<T extends FieldValues>(
  error: ZodError,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
  translate: (code: string) => string,
) {
  for (const issue of error.issues) {
    applyIssue(issue.path[0], issue.message, fields, setError, translate);
  }
}

export function applyApiIssues<T extends FieldValues>(
  issues: ApiIssue[],
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
  translate: (code: string) => string,
) {
  for (const issue of issues) {
    applyIssue(issue.path[0], issue.code, fields, setError, translate);
  }
}
