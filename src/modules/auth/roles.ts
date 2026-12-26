export const ROLE_VALUES = ["PLAYER", "ORGANIZER", "ADMIN"] as const;

export type RoleValue = (typeof ROLE_VALUES)[number];

export const Role = {
  PLAYER: "PLAYER",
  ORGANIZER: "ORGANIZER",
  ADMIN: "ADMIN",
} as const satisfies Record<RoleValue, RoleValue>;

const RANK: Record<RoleValue, number> = { PLAYER: 1, ORGANIZER: 2, ADMIN: 3 };

/** ADMIN can do everything, ORGANIZER everything a player can, and so on. */
export function hasRole(actual: RoleValue, required: RoleValue): boolean {
  return RANK[actual] >= RANK[required];
}
