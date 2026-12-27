import { PanelError, type PanelActor } from "../panel/errors.ts";

export function isDemoResetEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NEXT_PUBLIC_DEMO === "true";
}

/**
 * Guard shared by the admin API and the CLI: demo mode on, and (for the API)
 * an admin actor. The CLI passes `null` from a trusted local shell.
 */
export function assertDemoResetAllowed(actor: PanelActor, env: Record<string, string | undefined> = process.env): void {
  if (!isDemoResetEnabled(env)) throw new PanelError("demoDisabled");
  if (actor === null) return;
  if (actor.role !== "ADMIN") throw new PanelError("forbidden");
}
