/**
 * Demo account constants shared by the seed (`prisma/seed.ts`), the public
 * demo guide, and the README. Demo-only values; never used for real accounts.
 */
export const DEMO_PASSWORD = "ChessDemo2026";

export type DemoAccountRole = "ADMIN" | "ORGANIZER" | "PLAYER";

export type DemoAccount = { username: string; role: DemoAccountRole };

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { username: "admin_demo", role: "ADMIN" },
  { username: "organizer_demo", role: "ORGANIZER" },
  { username: "player_demo", role: "PLAYER" },
] as const;

export const DEMO_ADMIN_USERNAME = "admin_demo";
export const DEMO_PLAYER_USERNAME = "player_demo";
