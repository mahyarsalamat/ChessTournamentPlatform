import type { RoleValue } from "@/modules/auth/roles";

export type PanelActor = { id: string; username?: string; role: RoleValue } | null;

export type PanelIssue = { path: string; code: string };

export type PanelErrorCode =
  | "unauthorized"
  | "forbidden"
  | "notFound"
  | "validation"
  | "capacityBelowReserved"
  | "sectionHasRegistrations"
  | "feeRuleInUse"
  | "dormCapacityBelowReserved"
  | "hasConfirmedRegistrations"
  | "alreadyCanceled"
  | "notConfirmed"
  | "insufficientBalance"
  | "cannotChangeOwnRole"
  | "tournamentCanceled"
  | "userNotFound"
  | "organizerNotFound"
  | "slugTaken"
  | "demoDisabled";

export class PanelError extends Error {
  readonly code: PanelErrorCode;
  readonly issues: PanelIssue[];
  readonly httpStatus: number;

  constructor(code: PanelErrorCode, issues: PanelIssue[] = []) {
    super(code);
    this.name = "PanelError";
    this.code = code;
    this.issues = issues;
    this.httpStatus =
      code === "unauthorized"
        ? 401
        : code === "forbidden" || code === "demoDisabled"
          ? 403
          : code === "notFound" || code === "userNotFound" || code === "organizerNotFound"
            ? 404
            : code === "validation"
              ? 400
              : 409;
  }
}

/** Panel access: organizers and admins only. */
export function canAccessPanel(actor: PanelActor): boolean {
  return actor !== null && (actor.role === "ORGANIZER" || actor.role === "ADMIN");
}

export function canUseAdmin(actor: PanelActor): boolean {
  return actor !== null && actor.role === "ADMIN";
}

/**
 * Tournament management is allowed for the owning organizer and for admins.
 * Players, anonymous actors and other organizers are denied.
 */
export function canManageTournament(actor: PanelActor, organizerUserId: string): boolean {
  if (!actor) return false;
  if (actor.role === "ADMIN") return true;
  return actor.role === "ORGANIZER" && actor.id === organizerUserId;
}

export function assertPanelAccess(actor: PanelActor): void {
  if (!actor) throw new PanelError("unauthorized");
  if (!canAccessPanel(actor)) throw new PanelError("forbidden");
}

export function assertAdmin(actor: PanelActor): void {
  if (!actor) throw new PanelError("unauthorized");
  if (!canUseAdmin(actor)) throw new PanelError("forbidden");
}

export function assertCanManageTournament(actor: PanelActor, organizerUserId: string): void {
  if (!actor) throw new PanelError("unauthorized");
  if (!canManageTournament(actor, organizerUserId)) throw new PanelError("forbidden");
}
