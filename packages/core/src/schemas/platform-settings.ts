import { z } from "zod";

/** Ajustes de la plataforma que cambia el administrador (ADR 0030). */
export const platformSettingsSchema = z.object({
  whatsappReminders: z.enum(["on", "off"]),
});
