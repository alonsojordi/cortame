import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SalonNav } from "@/components/nav/salon-nav";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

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

  return (
    <div className="salon-shell">
      <SalonNav salonId={salon.id} salonName={salon.name} isOwner={salon.role === "owner"} />
      <div className="salon-content">{children}</div>
    </div>
  );
}
