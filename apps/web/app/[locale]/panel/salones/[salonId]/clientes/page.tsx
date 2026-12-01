import { Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { longDate, localDate } from "@/components/booking/format";
import { ClientList } from "@/components/clients/client-list";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { listClients } from "@/server/clients/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("clients");
  return { title: t("metaTitle") };
}

/** Clientes del salón (RF-24, RF-25): lista y búsqueda por nombre o teléfono. */
export default async function ClientsPage({ params }: { params: Promise<{ salonId: string }> }) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const [t, locale, { items }] = await Promise.all([
    getTranslations("clients"),
    getLocale(),
    listClients(session, salon.id),
  ]);
  const base = `/panel/salones/${salon.id}`;

  return (
    <>
      <p className="breadcrumb">
        <Link href={base}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>
      <ClientList
        salonId={salon.id}
        rows={items.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          erased: c.erased,
          visits: c.visits,
          noShows: c.noShows,
          nextLabel: c.nextAt
            ? longDate(localDate(Temporal.Instant.from(c.nextAt), salon.timeZone), locale)
            : null,
        }))}
      />
    </>
  );
}
