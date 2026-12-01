import { describe, expect, it } from "vitest";
import {
  CLIENT_RETENTION_MONTHS,
  PROCESSING_AGREEMENT_VERSION,
  acceptAgreementSchema,
  agreementCheckboxSchema,
} from "./legal";

describe("contrato de encargo", () => {
  it("la versión es una fecha", () => {
    expect(PROCESSING_AGREEMENT_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("el plazo de conservación es de 24 meses", () => {
    expect(CLIENT_RETENTION_MONTHS).toBe(24);
  });

  it("la casilla solo vale marcada", () => {
    expect(agreementCheckboxSchema.safeParse("on").success).toBe(true);
    expect(agreementCheckboxSchema.safeParse(null).success).toBe(false);
    expect(agreementCheckboxSchema.safeParse("").success).toBe(false);
  });

  it("solo se acepta la versión vigente", () => {
    const salonId = "5a10a000-0000-4000-8000-000000000001";
    expect(
      acceptAgreementSchema.safeParse({ salonId, version: PROCESSING_AGREEMENT_VERSION }).success,
    ).toBe(true);
    expect(acceptAgreementSchema.safeParse({ salonId, version: "2020-01-01" }).success).toBe(false);
    expect(
      acceptAgreementSchema.safeParse({ salonId: "x", version: PROCESSING_AGREEMENT_VERSION })
        .success,
    ).toBe(false);
  });
});
