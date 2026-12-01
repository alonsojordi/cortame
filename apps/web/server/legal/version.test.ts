import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CLIENT_RETENTION_MONTHS, PROCESSING_AGREEMENT_VERSION } from "@cortame/core";
import { LEGAL_UPDATED_ON } from "@cortame/i18n/legal";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  join(import.meta.dirname, "../../../../supabase/migrations/20261202000000_legal.sql"),
  "utf8",
);

describe("versión del contrato de encargo (ADR 0018)", () => {
  it("la base de datos usa la misma versión y el mismo plazo que el código", () => {
    expect(migration).toContain(`select '${PROCESSING_AGREEMENT_VERSION}'::text`);
    expect(migration).toContain(`p_months integer default ${CLIENT_RETENTION_MONTHS}`);
  });

  it("los textos legales llevan la fecha de la versión del contrato", () => {
    expect(LEGAL_UPDATED_ON).toBe(PROCESSING_AGREEMENT_VERSION);
  });
});
