import { z } from "zod";
import { normalizePhone } from "./salon";

/**
 * Fichas de cliente (RF-24, RF-25, RF-60). Los mismos límites que las restricciones de
 * public.clients y public.client_notes (migración client_files).
 */

export const CLIENT_NOTES_MAX = 2000;
export const CLIENT_NAME_MAX = 80;

const phoneSchema = z
  .string()
  .max(30)
  .transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "phone" });
      return z.NEVER;
    }
    return phone;
  });

/**
 * Editar el contacto de una ficha. El email o el móvil vacíos se guardan como «sin email» o
 * «sin móvil», pero la ficha necesita al menos uno de los dos (error en `contact`).
 */
export const clientContactSchema = z
  .object({
    clientId: z.uuid(),
    name: z.string().trim().min(1).max(CLIENT_NAME_MAX),
    phone: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .pipe(phoneSchema.nullable()),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "email")
      .transform((v) => (v === "" ? null : v)),
  })
  .superRefine((value, ctx) => {
    if (value.phone === null && value.email === null) {
      ctx.addIssue({ code: "custom", path: ["contact"], message: "contact" });
    }
  });
export type ClientContactInput = z.infer<typeof clientContactSchema>;

/** Notas privadas de la ficha: vacío las borra. */
export const clientNotesSchema = z.object({
  clientId: z.uuid(),
  notes: z.string().trim().max(CLIENT_NOTES_MAX),
});

/** Una nota técnica con fecha. */
export const clientNoteSchema = z.object({
  clientId: z.uuid(),
  body: z.string().trim().min(1).max(CLIENT_NOTES_MAX),
});

/** Unir dos fichas: la primera se queda, la segunda desaparece. */
export const mergeClientsSchema = z
  .object({ keepId: z.uuid(), removeId: z.uuid() })
  .refine((v) => v.keepId !== v.removeId, "same");

/** Minúsculas y sin tildes, igual que app.search_fold en Postgres. */
export function foldSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ç/g, "c")
    .replace(/ñ/g, "n");
}

export interface SearchableClient {
  name: string;
  /** Una ficha puede tener solo email: entonces no hay móvil. */
  phone: string | null;
}

/**
 * Búsqueda por nombre o teléfono (RF-25), sin distinguir mayúsculas ni tildes. Cada palabra
 * escrita tiene que aparecer en el nombre; si lo escrito parece un teléfono (al menos 3
 * dígitos) también vale una parte del número, con o sin espacios ni prefijo.
 */
export function searchClients<T extends SearchableClient>(
  clients: readonly T[],
  query: string,
): T[] {
  const words = foldSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...clients];
  const digits = query.replace(/\D/g, "");
  const phoneQuery = query.replace(/[\d\s.\-()+]/g, "") === "" && digits.length >= 3;
  return clients.filter((client) => {
    if (phoneQuery) {
      const phone = (client.phone ?? "").replace(/\D/g, "");
      return phone.includes(digits) || (digits.startsWith("00") && phone.includes(digits.slice(2)));
    }
    const name = foldSearch(client.name);
    return words.every((word) => name.includes(word));
  });
}
