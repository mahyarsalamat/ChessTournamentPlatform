import type { Locale } from "@/lib/i18n/routing";
import type { ProfileSection } from "@/modules/profiles/schemas";

export type ApiIssue = { path: string[]; code: string };

export function profileLoginUrl(locale: Locale): string {
  return `/${locale}/login?next=${encodeURIComponent(`/${locale}/profile`)}`;
}

export type ProfileSubmitResult =
  | { ok: true; values: unknown }
  | { ok: false; status: number; error?: string; issues?: ApiIssue[] };

export async function submitProfileSection(section: ProfileSection, values: unknown): Promise<ProfileSubmitResult> {
  try {
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section, values }),
    });
    const body = (await response.json().catch(() => null)) as
      | { ok?: boolean; values?: unknown; error?: string; issues?: ApiIssue[] }
      | null;
    if (response.ok && body?.ok) {
      return { ok: true, values: body.values };
    }
    return { ok: false, status: response.status, error: body?.error, issues: body?.issues };
  } catch {
    return { ok: false, status: 0 };
  }
}
