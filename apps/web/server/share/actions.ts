"use server";

import { imageAltSchema, salonProfileSchema } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess } from "../salons/queries";
import { MAX_UPLOAD_BYTES, processImage, type ImageError } from "./image";
import { isImageKind, MEDIA_BUCKET, newMediaPath } from "./media";
import { getSalonIdentity } from "./queries";

const IDENTITY = (salonId: string) => `/panel/salones/${salonId}/identidad`;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

const ERROR_CODES: Record<ImageError, string> = {
  empty: "archivo",
  tooLarge: "tamano",
  type: "tipo",
  corrupt: "corrupto",
};

/** Solo el owner cambia la identidad. Devuelve el id del salón o lleva al panel. */
async function ownerOf(formData: FormData) {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const salonId = z.uuid().safeParse(text(formData, "salonId"));
  if (!salonId.success) return redirect({ href: "/panel", locale });
  const salon = await getSalonAccess(session, salonId.data);
  if (!salon || salon.role !== "owner") return redirect({ href: "/panel", locale });
  return { session, locale, salonId: salonId.data };
}

/** Instagram y política de cancelación (RF-30, RF-3C). */
export async function saveSalonProfile(formData: FormData): Promise<void> {
  const { session, locale, salonId } = await ownerOf(formData);
  const parsed = salonProfileSchema.safeParse({
    salonId,
    instagram: text(formData, "instagram"),
    cancellationPolicy: text(formData, "cancellationPolicy"),
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0] === "instagram" ? "instagram" : "politica";
    return redirect({ href: `${IDENTITY(salonId)}?error=${field}`, locale });
  }
  const { data, error } = await session.supabase
    .from("salons")
    .update({
      instagram: parsed.data.instagram,
      cancellation_policy: parsed.data.cancellationPolicy || null,
    })
    .eq("id", salonId)
    .select("id");
  const saved = !error && (data?.length ?? 0) === 1;
  redirect({ href: `${IDENTITY(salonId)}?${saved ? "guardado=perfil" : "error=guardar"}`, locale });
}

/**
 * Sube el logotipo o la portada (RF-30). Valida en servidor el tamaño, el contenido real y el
 * texto alternativo; recodifica la imagen (sin EXIF) y la guarda en la carpeta del salón.
 * Storage y la RLS de salons repiten el permiso: solo owner con MFA.
 */
export async function uploadSalonImage(formData: FormData): Promise<void> {
  const { session, locale, salonId } = await ownerOf(formData);
  const kind = text(formData, "kind");
  const back = (query: string) => redirect({ href: `${IDENTITY(salonId)}?${query}`, locale });
  if (!isImageKind(kind)) return back("error=guardar");

  const alt = imageAltSchema.safeParse(text(formData, "alt"));
  if (!alt.success) return back(`error=alt-${kind}`);

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return back(`error=archivo-${kind}`);
  // Se mira el tamaño antes de leer el archivo entero.
  if (file.size > MAX_UPLOAD_BYTES) return back(`error=tamano-${kind}`);

  const processed = await processImage(new Uint8Array(await file.arrayBuffer()), kind);
  if (!processed.ok) return back(`error=${ERROR_CODES[processed.error]}-${kind}`);

  const before = await getSalonIdentity(session, salonId);
  const newPath = newMediaPath(salonId, kind);
  const upload = await session.supabase.storage
    .from(MEDIA_BUCKET)
    .upload(newPath, processed.data, { contentType: "image/webp", upsert: false });
  if (upload.error) return back(`error=guardar-${kind}`);

  const columns =
    kind === "logo"
      ? { logo_path: newPath, logo_alt: alt.data }
      : { cover_path: newPath, cover_alt: alt.data };
  const { data, error } = await session.supabase
    .from("salons")
    .update(columns)
    .eq("id", salonId)
    .select("id");
  if (error || (data?.length ?? 0) !== 1) {
    await session.supabase.storage.from(MEDIA_BUCKET).remove([newPath]);
    return back(`error=guardar-${kind}`);
  }
  const old = kind === "logo" ? before?.logo?.path : before?.cover?.path;
  if (old) await session.supabase.storage.from(MEDIA_BUCKET).remove([old]);
  back(`guardado=${kind}`);
}

/** Quita el logotipo o la portada y borra el archivo. */
export async function removeSalonImage(formData: FormData): Promise<void> {
  const { session, locale, salonId } = await ownerOf(formData);
  const kind = text(formData, "kind");
  const back = (query: string) => redirect({ href: `${IDENTITY(salonId)}?${query}`, locale });
  if (!isImageKind(kind)) return back("error=guardar");

  const before = await getSalonIdentity(session, salonId);
  const old = kind === "logo" ? before?.logo?.path : before?.cover?.path;
  const columns =
    kind === "logo" ? { logo_path: null, logo_alt: null } : { cover_path: null, cover_alt: null };
  const { data, error } = await session.supabase
    .from("salons")
    .update(columns)
    .eq("id", salonId)
    .select("id");
  if (error || (data?.length ?? 0) !== 1) return back(`error=guardar-${kind}`);
  if (old) await session.supabase.storage.from(MEDIA_BUCKET).remove([old]);
  back(`guardado=quitado-${kind}`);
}
