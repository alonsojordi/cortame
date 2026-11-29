"use server";

import { salonListedSchema } from "@cortame/core";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { requirePanelSession } from "../auth/guard";
import { getSalonAccess } from "../salons/queries";

/**
 * El dueño decide si su salón sale en el buscador de Cortame (RF-3D, ADR 0013). Valida en
 * servidor (RNF-20). La RLS de salons solo deja cambiarlo al owner, con la MFA si la tiene.
 */
export async function setSalonListed(formData: FormData): Promise<void> {
  const session = await requirePanelSession();
  const locale = await getLocale();
  const parsed = salonListedSchema.safeParse({
    salonId: formData.get("salonId"),
    listed: formData.get("listed"),
  });
  if (!parsed.success) return redirect({ href: "/panel", locale });

  const { salonId, listed } = parsed.data;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") return redirect({ href: "/panel", locale });

  const { data, error } = await session.supabase
    .from("salons")
    .update({ listed })
    .eq("id", salonId)
    .select("id");
  const saved = !error && (data?.length ?? 0) === 1;
  redirect({
    href: `/panel/salones/${salonId}?buscador=${saved ? (listed ? "visible" : "oculto") : "error"}`,
    locale,
  });
}
