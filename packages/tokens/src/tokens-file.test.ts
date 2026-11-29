import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cssVariables } from "./css.ts";

describe("tokens.css", () => {
  it("está al día con los tokens (regenera con pnpm --filter @cortame/tokens build:css)", () => {
    const file = readFileSync(new URL("../tokens.css", import.meta.url), "utf8");
    expect(file.endsWith(cssVariables())).toBe(true);
  });
});
