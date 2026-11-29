import { z } from "zod";

/**
 * Administración de la plataforma (ADR 0006). Las cuentas administradoras se configuran en
 * la variable de servidor PLATFORM_ADMIN_EMAILS (correos separados por comas). El correo
 * sale del JWT verificado en servidor, y Supabase solo lo emite tras confirmar el correo.
 */
export function parseAdminEmails(value: string | undefined): Set<string> {
  const emails = new Set<string>();
  for (const raw of (value ?? "").split(",")) {
    const email = z.email().safeParse(raw.trim().toLowerCase());
    if (email.success) emails.add(email.data);
  }
  return emails;
}

export function isPlatformAdmin(email: unknown, value: string | undefined): boolean {
  if (typeof email !== "string" || email === "") return false;
  return parseAdminEmails(value).has(email.trim().toLowerCase());
}

export function isPlatformAdminFromProcess(email: unknown): boolean {
  return isPlatformAdmin(email, process.env.PLATFORM_ADMIN_EMAILS);
}
