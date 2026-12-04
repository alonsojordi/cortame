/**
 * Texto de «Tus datos» sobre los recordatorios por WhatsApp. Todavía no se envían de forma
 * automática (RF-45, de pago): por decisión de Jordi (2026-12-03) el texto ya los anuncia.
 * Para quitar el anuncio, sin tocar el código, basta definir WHATSAPP_REMINDERS=off en Vercel.
 * Cualquier otro valor, o la variable sin definir, lo deja visible. Ver docs/06-limitaciones.
 */
type Env = Partial<Record<"WHATSAPP_REMINDERS", string | undefined>>;

export function announcesWhatsappReminders(env: Env): boolean {
  return env.WHATSAPP_REMINDERS !== "off";
}

/** Lee el interruptor del entorno del proceso (solo en servidor). */
export function announcesWhatsappRemindersFromProcess(): boolean {
  return announcesWhatsappReminders({ WHATSAPP_REMINDERS: process.env.WHATSAPP_REMINDERS });
}
