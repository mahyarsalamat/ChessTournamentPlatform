export type PanelApiIssue = { path: string[]; code: string };

export type PanelApiResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: number; error?: string; issues?: PanelApiIssue[] };

export async function panelFetch(path: string, init: RequestInit): Promise<PanelApiResult> {
  try {
    const response = await fetch(path, init);
    const body = (await response.json().catch(() => null)) as
      | { ok?: boolean; error?: string; issues?: PanelApiIssue[] }
      | null;
    if (response.ok && body?.ok) {
      return { ok: true, body: body as Record<string, unknown> };
    }
    return { ok: false, status: response.status, error: body?.error, issues: body?.issues };
  } catch {
    return { ok: false, status: 0 };
  }
}

export function panelJsonInit(method: string, payload: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  };
}
