"use server";

import { acceptAgreementSchema } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess } from "../salons/queries";

/**
 * El propietario acepta la versión vigente del contrato de encargo desde el panel, para los
 * salones creados antes del contrato o cuando haya una versión nueva (RNF-52, ADR 0018).
 * Valida en servidor (RNF-20). La base de datos vuelve a comprobar que es el owner, la MFA
 * si la tiene y la versión, y guarda quién y cuándo.
 */
export async function acceptProcessingAgreement(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const parsed = acceptAgreementSchema.safeParse({
    salonId: formData.get("salonId"),
    version: formData.get("version"),
  });
  if (!parsed.success) return redirect({ href: "/panel", locale });

  const { salonId, version } = parsed.data;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") return redirect({ href: "/panel", locale });

  const { error } = await session.supabase.rpc("accept_processing_agreement", {
    p_salon_id: salonId,
    p_version: version,
  });
  redirect({
    href: `/panel/salones/${salonId}/contrato?aviso=${error ? "error" : "aceptado"}`,
    locale,
  });
}
