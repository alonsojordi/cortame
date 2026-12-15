import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { pendingSteps, showSetup } = await import("./setup");

const base = {
  hasServices: false,
  hasHours: false,
  hasTeam: false,
  hasShared: false,
  dismissed: false,
};

describe("primeros pasos", () => {
  it("cuenta los pasos pendientes", () => {
    expect(pendingSteps(base)).toBe(4);
    expect(pendingSteps({ ...base, hasServices: true, hasTeam: true })).toBe(2);
    expect(
      pendingSteps({ ...base, hasServices: true, hasHours: true, hasTeam: true, hasShared: true }),
    ).toBe(0);
  });

  it("se enseña mientras falte algo", () => {
    expect(showSetup(base)).toBe(true);
    expect(showSetup({ ...base, hasServices: true, hasHours: true, hasTeam: true })).toBe(true);
  });

  it("desaparece al completarlo o al cerrarlo", () => {
    expect(
      showSetup({
        hasServices: true,
        hasHours: true,
        hasTeam: true,
        hasShared: true,
        dismissed: false,
      }),
    ).toBe(false);
    expect(showSetup({ ...base, dismissed: true })).toBe(false);
    expect(showSetup(null)).toBe(false);
  });
});
