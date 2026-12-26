import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "./session";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getLocale: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("./session", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("next-intl/server", () => ({ getLocale: mocks.getLocale }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { ForbiddenError, requireRole, requireUser } from "./guards";

const player: SessionUser = { id: "u1", username: "player_1", role: "PLAYER" };
const organizer: SessionUser = { id: "u2", username: "organizer_1", role: "ORGANIZER" };
const admin: SessionUser = { id: "u3", username: "admin_1", role: "ADMIN" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getLocale.mockResolvedValue("en");
  mocks.redirect.mockImplementation((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  });
});

describe("requireRole", () => {
  it("rejects a player with ForbiddenError when organizer access is required", async () => {
    mocks.getCurrentUser.mockResolvedValue(player);
    await expect(requireRole("ORGANIZER")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requireRole("ORGANIZER")).rejects.toMatchObject({ requiredRole: "ORGANIZER" });
  });

  it("rejects an organizer when admin access is required", async () => {
    mocks.getCurrentUser.mockResolvedValue(organizer);
    await expect(requireRole("ADMIN")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("allows an organizer or admin into organizer areas", async () => {
    mocks.getCurrentUser.mockResolvedValue(organizer);
    await expect(requireRole("ORGANIZER")).resolves.toEqual(organizer);
    mocks.getCurrentUser.mockResolvedValue(admin);
    await expect(requireRole("ORGANIZER")).resolves.toEqual(admin);
    await expect(requireRole("ADMIN")).resolves.toEqual(admin);
  });

  it("allows a player into player areas", async () => {
    mocks.getCurrentUser.mockResolvedValue(player);
    await expect(requireRole("PLAYER")).resolves.toEqual(player);
  });

  it("redirects unauthenticated visitors to login instead of throwing ForbiddenError", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    await expect(requireRole("ORGANIZER")).rejects.toThrow("NEXT_REDIRECT:/en/login?next=%2Fen%2Fprofile");
    expect(mocks.redirect).toHaveBeenCalledWith("/en/login?next=%2Fen%2Fprofile");
  });
});

describe("requireUser", () => {
  it("returns the signed-in user", async () => {
    mocks.getCurrentUser.mockResolvedValue(player);
    await expect(requireUser("/en/wallet")).resolves.toEqual(player);
  });

  it("redirects with the requested page as a relative next path", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    await expect(requireUser("/en/wallet")).rejects.toThrow("NEXT_REDIRECT:/en/login?next=%2Fen%2Fwallet");
    expect(mocks.getLocale).toHaveBeenCalled();
  });
});
