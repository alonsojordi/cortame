"use server";

import {
  clientContactSchema,
  clientNoteSchema,
  clientNotesSchema,
  mergeClientsSchema,
} from "@cortame/core";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess } from "../salons/queries";

/**
 * Acciones sobre las fichas de cliente (RF-24, RF-60). Se valida con Zod (RNF-20) y se llama
 * a Postgres con la sesión de la persona: allí se comprueba el rol (app.can_edit_client_notes,
 * app.can_manage_clients) y la RLS. Sin datos personales en errores ni logs.
 */

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

const CLIENTS = (salonId: string) => `/panel/salones/${salonId}/clientes`;
const FILE = (salonId: string, clientId: string) => `${CLIENTS(salonId)}/${clientId}`;

/** Código de aviso según el error de Postgres. */
function failure(code: string | undefined): string {
  if (code === "42501") return "forbidden";
  if (code === "23505") return "phoneTaken";
  if (code === "55000") return "blocked";
  return "error";
}

/** Valida el salón y la ficha del formulario y comprueba que la persona es miembro. */
async function context(formData: FormData) {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const ids = z
    .object({ salonId: z.uuid(), clientId: z.uuid() })
    .safeParse({ salonId: text(formData, "salonId"), clientId: text(formData, "clientId") });
  if (!ids.success) return redirect({ href: "/panel", locale });
  const salon = await getSalonAccess(session, ids.data.salonId);
  if (!salon) return redirect({ href: "/panel", locale });
  return { session, locale, salonId: salon.id, clientId: ids.data.clientId };
}

export async function saveClientNotes(formData: FormData): Promise<void> {
  const { session, locale, salonId, clientId } = await context(formData);
  const parsed = clientNotesSchema.safeParse({ clientId, notes: text(formData, "notes") });
  if (!parsed.success) {
    return redirect({ href: `${FILE(salonId, clientId)}?error=notas`, locale });
  }
  const { error } = await session.supabase.rpc("set_client_notes", {
    p_client_id: clientId,
    p_notes: parsed.data.notes,
  });
  const result = error ? `error=${failure(error.code)}` : "aviso=notas";
  redirect({ href: `${FILE(salonId, clientId)}?${result}`, locale });
}

export async function addClientNote(formData: FormData): Promise<void> {
  const { session, locale, salonId, clientId } = await context(formData);
  const parsed = clientNoteSchema.safeParse({ clientId, body: text(formData, "body") });
  if (!parsed.success) {
    return redirect({ href: `${FILE(salonId, clientId)}?error=nota`, locale });
  }
  const { error } = await session.supabase.rpc("add_client_note", {
    p_client_id: clientId,
    p_body: parsed.data.body,
  });
  const result = error ? `error=${failure(error.code)}` : "aviso=nota";
  redirect({ href: `${FILE(salonId, clientId)}?${result}`, locale });
}

export async function deleteClientNote(formData: FormData): Promise<void> {
  const { session, locale, salonId, clientId } = await context(formData);
  const noteId = z.uuid().safeParse(text(formData, "noteId"));
  if (!noteId.success) return redirect({ href: FILE(salonId, clientId), locale });
  const { error } = await session.supabase.rpc("delete_client_note", { p_note_id: noteId.data });
  const result = error ? `error=${failure(error.code)}` : "aviso=notaBorrada";
  redirect({ href: `${FILE(salonId, clientId)}?${result}`, locale });
}

export async function updateClientContact(formData: FormData): Promise<void> {
  const { session, locale, salonId, clientId } = await context(formData);
  const edit = `${FILE(salonId, clientId)}/editar`;
  const parsed = clientContactSchema.safeParse({
    clientId,
    name: text(formData, "name"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
  });
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map((i) => String(i.path[0])));
    const field = ["name", "phone", "email", "contact"].find((f) => fields.has(f)) ?? "name";
    return redirect({ href: `${edit}?error=${field}`, locale });
  }
  const { error } = await session.supabase.rpc("update_client_contact", {
    p_client_id: clientId,
    p_name: parsed.data.name,
    ...(parsed.data.phone ? { p_phone: parsed.data.phone } : {}),
    p_email: parsed.data.email ?? undefined,
  });
  if (error) return redirect({ href: `${edit}?error=${failure(error.code)}`, locale });
  redirect({ href: `${FILE(salonId, clientId)}?aviso=contacto`, locale });
}

/** Une dos fichas: la de la página se queda y la elegida desaparece (con confirmación). */
export async function mergeClients(formData: FormData): Promise<void> {
  const { session, locale, salonId, clientId } = await context(formData);
  const merge = `${FILE(salonId, clientId)}/unir`;
  const parsed = mergeClientsSchema.safeParse({
    keepId: clientId,
    removeId: text(formData, "removeId"),
  });
  if (!parsed.success) return redirect({ href: `${merge}?error=error`, locale });
  const { error } = await session.supabase.rpc("merge_clients", {
    p_keep_id: parsed.data.keepId,
    p_remove_id: parsed.data.removeId,
  });
  if (error) return redirect({ href: `${merge}?error=${failure(error.code)}`, locale });
  redirect({ href: `${FILE(salonId, clientId)}?aviso=unida`, locale });
}

/** Suprime los datos del cliente (RGPD art. 17). Solo el propietario; lo comprueba Postgres. */
export async function eraseClient(formData: FormData): Promise<void> {
  const { session, locale, salonId, clientId } = await context(formData);
  const erase = `${FILE(salonId, clientId)}/suprimir`;
  if (text(formData, "confirm") !== "yes") {
    return redirect({ href: `${erase}?error=confirmar`, locale });
  }
  const { error } = await session.supabase.rpc("erase_client", { p_client_id: clientId });
  if (error) {
    const code = error.code === "55000" ? "upcoming" : failure(error.code);
    return redirect({ href: `${erase}?error=${code}`, locale });
  }
  redirect({ href: `${FILE(salonId, clientId)}?aviso=suprimida`, locale });
}
