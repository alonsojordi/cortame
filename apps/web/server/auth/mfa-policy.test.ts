import { describe, expect, it } from "vitest";
import { decideMfaRequirement, type MfaFacts } from "./mfa-policy";

function facts(overrides: Partial<MfaFacts> & { hasAppointments?: boolean; dbTestMode?: boolean }) {
  const { hasAppointments = false, dbTestMode = false, ...rest } = overrides;
  return {
    needsMfa: true,
    currentLevel: "aal1",
    nextLevel: "aal1",
    webTestMode: false,
    deferral: () => Promise.resolve({ hasAppointments, dbTestMode }),
    ...rest,
  } satisfies MfaFacts;
}

describe("MFA de propietarios (RNF-01, ADR 0010)", () => {
  it("no aplica a quien no es owner ni administrador", async () => {
    expect(await decideMfaRequirement(facts({ needsMfa: false, hasAppointments: true }))).toBe(
      "none",
    );
  });

  it("con la MFA activada y aal1, pide verificarla en los dos modos", async () => {
    for (const mode of [true, false]) {
      expect(
        await decideMfaRequirement(
          facts({ nextLevel: "aal2", webTestMode: mode, dbTestMode: mode, hasAppointments: true }),
        ),
      ).toBe("verify");
    }
  });

  it("con aal2 no pide nada", async () => {
    expect(await decideMfaRequirement(facts({ currentLevel: "aal2", nextLevel: "aal2" }))).toBe(
      "none",
    );
  });

  it("sin citas, se puede aplazar aunque el modo prueba esté apagado", async () => {
    expect(await decideMfaRequirement(facts({ hasAppointments: false }))).toBe("suggest");
  });

  it("modo apagado y con citas: es obligatoria", async () => {
    expect(await decideMfaRequirement(facts({ hasAppointments: true }))).toBe("enroll");
  });

  it("modo prueba en la web y en la base de datos: se puede aplazar aunque haya citas", async () => {
    expect(
      await decideMfaRequirement(
        facts({ hasAppointments: true, webTestMode: true, dbTestMode: true }),
      ),
    ).toBe("suggest");
  });

  it("si la web y la base de datos no coinciden, gana la regla estricta", async () => {
    expect(await decideMfaRequirement(facts({ hasAppointments: true, webTestMode: true }))).toBe(
      "enroll",
    );
    expect(await decideMfaRequirement(facts({ hasAppointments: true, dbTestMode: true }))).toBe(
      "enroll",
    );
  });
});
