import { describe, expect, it } from "vitest";
import { platformSettingsSchema } from "./platform-settings";

describe("platformSettingsSchema", () => {
  it("acepta on y off", () => {
    expect(platformSettingsSchema.safeParse({ whatsappReminders: "on" }).success).toBe(true);
    expect(platformSettingsSchema.safeParse({ whatsappReminders: "off" }).success).toBe(true);
  });
  it("rechaza cualquier otro valor", () => {
    expect(platformSettingsSchema.safeParse({ whatsappReminders: "yes" }).success).toBe(false);
    expect(platformSettingsSchema.safeParse({}).success).toBe(false);
  });
});
