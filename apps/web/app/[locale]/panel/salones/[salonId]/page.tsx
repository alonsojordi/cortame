import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { getSalonSlug } from "@/server/appointments/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { bookingPath } from "@/server/booking/paths";
import { serverEnv } from "@/server/env";
import { getSalonAccess } from "@/server/salons/queries";

/** Inicio del salón: las secciones están en el menú; aquí, la página de reservas. */
export default async function SalonHomePage({ params }: { params: Promise<{ salonId: string }> }) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  // Sin membership, 404: no se revela si el salón existe.
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const [t, tAppointments, slug] = await Promise.all([
    getTranslations("salonHome"),
    getTranslations("appointments"),
    getSalonSlug(session, salon.id),
  ]);
  const publicUrl = slug
    ? new URL(bookingPath(salon.defaultLocale, slug), serverEnv().SITE_URL).toString()
    : null;

  return (
    <>
      <h1>{salon.name}</h1>
      <p>{t("intro")}</p>
      {publicUrl ? (
        <section className="share" aria-labelledby="enlace">
          <h2 id="enlace">{tAppointments("link")}</h2>
          <p className="hint">{tAppointments("linkHint")}</p>
          {/* La dirección como texto, para copiarla; el enlace lleva un nombre claro. */}
          <p className="share-url" dir="ltr">
            {publicUrl}
          </p>
          <div className="share-actions">
            <a className="button-primary" href={publicUrl}>
              {t("openPage")}
            </a>
            <CopyLink
              url={publicUrl}
              label={tAppointments("copy")}
              copiedLabel={tAppointments("copied")}
            />
          </div>
        </section>
      ) : null}
    </>
  );
}
