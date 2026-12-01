"use server";

import {
  PROCESSING_AGREEMENT_VERSION,
  agreementCheckboxSchema,
  createSalonSchema,
  slugify,
} from "@cortame/core";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { createSupabaseServerClient } from "../supabase/server";

export type SalonField = "name" | "slug" | "phone" | "address" | "agreement";
export type CreateSalonError = SalonField | "slugAuto" | "slugTaken" | "limit" | "generic";

export interface CreateSalonState {
  errors: CreateSalonError[];
  values: Record<string, string>;
}

const FIELDS = ["name", "slug", "timeZone", "defaultLocale", "phone", "address"] as const;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Alta del salón (RF-02, RF-04).
 * - Valida en servidor con createSalonSchema (RNF-20); la BD repite las reglas con checks.
 * - public.create_salon crea salón y membership owner en una transacción, y guarda la
 *   aceptación del contrato de encargo (RGPD art. 28, RNF-52, ADR 0018).
 * - Sin datos personales en logs (RNF-41): no se registra nada del formulario.
 */
export async function createSalon(
  _prev: CreateSalonState,
  formData: FormData,
): Promise<CreateSalonState> {
  const values = Object.fromEntries(FIELDS.map((key) => [key, text(formData, key)]));
  const name = values["name"] ?? "";
  const slugGiven = Boolean(values["slug"]?.trim());
  const parsed = createSalonSchema.safeParse({
    ...values,
    slug: slugGiven ? values["slug"] : slugify(name),
  });

  // La casilla del contrato no se devuelve marcada: hay que marcarla a conciencia cada vez.
  const agreed = agreementCheckboxSchema.safeParse(formData.get("agreement")).success;

  if (!parsed.success) {
    const errors: CreateSalonError[] = [
      ...new Set(
        parsed.error.issues
          .map((issue) => String(issue.path[0]))
          .filter((field): field is SalonField =>
            ["name", "slug", "phone", "address"].includes(field),
          )
          // Si el slug salió del nombre, el problema es el nombre corto, no lo escrito.
          .map((field): CreateSalonError => (field === "slug" && !slugGiven ? "slugAuto" : field)),
      ),
    ];
    if (!agreed) errors.push("agreement");
    return { errors: errors.length > 0 ? errors : ["generic"], values };
  }
  if (!agreed) return { errors: ["agreement"], values };

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const locale = await getLocale();
  if (!claims?.claims) {
    redirect({ href: "/entrar", locale });
  }

  const input = parsed.data;
  const { error } = await supabase.rpc("create_salon", {
    p_name: input.name,
    p_slug: input.slug,
    p_time_zone: input.timeZone,
    p_default_locale: input.defaultLocale,
    p_phone: input.phone ?? undefined,
    p_address: input.address ?? undefined,
    p_agreement_version: PROCESSING_AGREEMENT_VERSION,
  });

  if (error) {
    if (error.code === "23505") return { errors: ["slugTaken"], values };
    if (error.code === "P0001" && error.hint === "salon_limit")
      return { errors: ["limit"], values };
    if (error.code === "P0001" && error.hint === "agreement_required")
      return { errors: ["agreement"], values };
    return { errors: ["generic"], values };
  }

  // Recién creado, la persona es owner: toca activar la MFA (RNF-01). Si ya la tenía, el
  // panel la deja pasar directamente.
  redirect({ href: "/panel/seguridad/activar?creado=1", locale });
  return { errors: [], values };
}
