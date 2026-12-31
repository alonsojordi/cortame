"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess } from "../salons/queries";
import { executeSalonDeletion } from "./execute";
import { WAIT_OPTIONS } from "./queries";

/**
 * Pedir, cancelar y ejecutar la baja de un salón (RF-65, ADR 0023). Solo el propietario; la base
 * de datos comprueba además la MFA y que haya una exportación de los últimos 7 días. Se valida con
 * Zod (RNF-20) y se responde por la dirección con un código, nunca con datos.
 */

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

const PAGE = (salonId: string) => `/panel/salones/${salonId}/datos/baja`;

async function ownerOf(formData: FormData) {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const salonId = z.uuid().safeParse(text(formData, "salonId"));
  if (!salonId.success) return redirect({ href: "/panel", locale });
  const salon = await getSalonAccess(session, salonId.data);
  if (!salon || salon.role !== "owner") return redirect({ href: "/panel", locale });
  return { session, locale, salonId: salonId.data };
}

function failure(code: string | undefined): string {
  if (code === "55000") return "exportacion";
  if (code === "42501") return "permiso";
  if (code === "23505") return "pedida";
  return "error";
}

const requestSchema = z.object({
  waitDays: z
    .string()
    .transform(Number)
    .pipe(z.number().refine((n) => (WAIT_OPTIONS as readonly number[]).includes(n))),
  confirm: z.literal("on"),
});

export async function requestDeletion(formData: FormData): Promise<void> {
  const { session, locale, salonId } = await ownerOf(formData);
  const parsed = requestSchema.safeParse({
    waitDays: text(formData, "waitDays"),
    confirm: text(formData, "confirm"),
  });
  if (!parsed.success) return redirect({ href: `${PAGE(salonId)}?error=datos`, locale });
  const { error } = await session.supabase.rpc("request_salon_deletion", {
    p_salon_id: salonId,
    p_wait_days: parsed.data.waitDays,
  });
  const result = error ? `error=${failure(error.code)}` : "aviso=pedida";
  redirect({ href: `${PAGE(salonId)}?${result}`, locale });
}

export async function cancelDeletion(formData: FormData): Promise<void> {
  const { session, locale, salonId } = await ownerOf(formData);
  const { error } = await session.supabase.rpc("cancel_salon_deletion", { p_salon_id: salonId });
  const result = error ? `error=${failure(error.code)}` : "aviso=cancelada";
  redirect({ href: `${PAGE(salonId)}?${result}`, locale });
}

/** Borrar ya, cuando la espera ha terminado (sin esperar a la tarea programada). */
export async function deleteNow(formData: FormData): Promise<void> {
  const { session, locale, salonId } = await ownerOf(formData);
  // La base de datos comprueba de forma explícita: propietario, segundo factor y espera vencida.
  const { data: due, error: dueError } = await session.supabase.rpc("owner_deletion_due", {
    p_salon_id: salonId,
  });
  if (dueError)
    return redirect({ href: `${PAGE(salonId)}?error=${failure(dueError.code)}`, locale });
  if (!due) return redirect({ href: `${PAGE(salonId)}?error=espera`, locale });
  const result = await executeSalonDeletion(salonId);
  if (!result.ok) return redirect({ href: `${PAGE(salonId)}?error=error`, locale });
  // El salón ya no existe: se lleva a la persona a su justificante.
  redirect({ href: `/baja/${result.receiptId}`, locale });
}
