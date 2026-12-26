"use client";

import { createContext, useContext } from "react";
import type { RoleValue } from "@/modules/auth/roles";

export type ClientSessionUser = {
  id: string;
  username: string;
  role: RoleValue;
};

const SessionContext = createContext<ClientSessionUser | null>(null);

/** Supplied by the locale layout from the server's getCurrentUser(). */
export function SessionProvider({ user, children }: { user: ClientSessionUser | null; children: React.ReactNode }) {
  return <SessionContext.Provider value={user}>{children}</SessionContext.Provider>;
}

export function useSession(): { user: ClientSessionUser | null } {
  return { user: useContext(SessionContext) };
}
