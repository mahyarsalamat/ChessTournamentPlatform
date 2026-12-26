import type { ZodError } from "zod";

export type ApiIssue = { path: string[]; code: string };

/** Converts zod issues into small translatable codes for API responses. */
export function zodIssues(error: ZodError): ApiIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.map((segment) => String(segment)),
    code: issue.message || "invalid",
  }));
}
