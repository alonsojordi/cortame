import { describe, expect, it } from "vitest";
import { announcesWhatsappReminders } from "./whatsapp";

describe("announcesWhatsappReminders", () => {
  it("anuncia los recordatorios salvo que se apague expresamente", () => {
    expect(announcesWhatsappReminders({})).toBe(true);
    expect(announcesWhatsappReminders({ WHATSAPP_REMINDERS: "on" })).toBe(true);
    expect(announcesWhatsappReminders({ WHATSAPP_REMINDERS: "" })).toBe(true);
    expect(announcesWhatsappReminders({ WHATSAPP_REMINDERS: "off" })).toBe(false);
  });
});
