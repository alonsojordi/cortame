import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { SalonNav } from "@/components/nav/salon-nav";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getPendingDeletion } from "@/server/deletion/queries";
import { getSalonAccess } from "@/server/salons/queries";

/**
 * Título de cada pantalla del salón: «Pantalla · Salón · Cortame» (WCAG 2.2, criterio 2.4.2). La
 * pantalla la pone cada página; aquí se añade el nombre del salón.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ salonId: string }>;
}): Promise<Metadata> {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) return {};
  return {
    title: { default: `${salon.name} · Cortame`, template: `%s · ${salon.name} · Cortame` },
  };
}

/** Todas las páginas de un salón comparten su menú de secciones. */
export default async function SalonLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ salonId: string }>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  // Sin membership, 404: no se revela si el salón existe (como en cada página).
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();

  // Si el propietario ha pedido la baja, se lo recordamos en todas las pantallas del salón.
  const isOwner = salon.role === "owner";
  const pending = isOwner ? await getPendingDeletion(session, salon.id) : null;
  const [t, format] = pending
    ? await Promise.all([getTranslations("deletionPage"), getFormatter()])
    : [null, null];

  return (
    <div className="salon-shell">
      <SalonNav salonId={salon.id} salonName={salon.name} isOwner={isOwner} />
      <div className="salon-content">
        {pending && t && format ? (
          <p className="notice" role="note">
            {pending.due
              ? t("bannerDue")
              : t("banner", {
                  date: format.dateTime(new Date(pending.scheduledAt), {
                    dateStyle: "long",
                    timeZone: salon.timeZone,
                  }),
                })}{" "}
            <Link href={`/panel/salones/${salon.id}/datos/baja`}>{t("bannerLink")}</Link>
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}
