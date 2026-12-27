import { describe, expect, it } from "vitest";
import { assertDemoResetAllowed, isDemoResetEnabled } from "./demo-reset-guard";
import { PanelError } from "../panel/errors";

const admin = { id: "admin-1", username: "admin_demo", role: "ADMIN" as const };
const organizer = { id: "org-1", username: "organizer_demo", role: "ORGANIZER" as const };
const player = { id: "player-1", username: "player_demo", role: "PLAYER" as const };
const demoOn = { NEXT_PUBLIC_DEMO: "true" };
const demoOff = { NEXT_PUBLIC_DEMO: "false" };

describe("demo reset guard", () => {
  it("is enabled only when NEXT_PUBLIC_DEMO=true", () => {
    expect(isDemoResetEnabled(demoOn)).toBe(true);
    expect(isDemoResetEnabled(demoOff)).toBe(false);
    expect(isDemoResetEnabled({})).toBe(false);
  });

  it("allows an admin in demo mode and the trusted CLI (null actor)", () => {
    expect(() => assertDemoResetAllowed(admin, demoOn)).not.toThrow();
    expect(() => assertDemoResetAllowed(null, demoOn)).not.toThrow();
  });

  it("rejects anonymous, player and organizer actors", () => {
    const organizerActor = organizer;
    expect(() => assertDemoResetAllowed(player, demoOn)).toThrowError(expect.objectContaining({ code: "forbidden" }));
    expect(() => assertDemoResetAllowed(organizerActor, demoOn)).toThrowError(expect.objectContaining({ code: "forbidden" }));
    expect(() => assertDemoResetAllowed(null, demoOff)).toThrowError(expect.objectContaining({ code: "demoDisabled" }));
  });

  it("rejects everyone when demo mode is off", () => {
    expect(() => assertDemoResetAllowed(admin, demoOff)).toThrowError(PanelError);
    expect(() => assertDemoResetAllowed(admin, {})).toThrowError(expect.objectContaining({ code: "demoDisabled" }));
  });
});
