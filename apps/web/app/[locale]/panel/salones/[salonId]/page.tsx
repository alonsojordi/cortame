import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { SubmitButton } from "@/components/submit-button";
import { getSalonSlug } from "@/server/appointments/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { bookingPath } from "@/server/booking/paths";
import { setSalonListed } from "@/server/directory/actions";
import { getSalonListed } from "@/server/directory/queries";
import { serverEnv } from "@/server/env";
import { getSalonAccess } from "@/server/salons/queries";

/** Inicio del salón: las secciones están en el menú; aquí, la página de reservas. */
const LISTED_NOTICES = {
  visible: "listedSavedOn",
  oculto: "listedSavedOff",
} as const;

export default async function SalonHomePage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  // Sin membership, 404: no se revela si el salón existe.
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const [t, tAppointments, slug, listed, query] = await Promise.all([
    getTranslations("salonHome"),
    getTranslations("appointments"),
    getSalonSlug(session, salon.id),
    getSalonListed(session, salon.id),
    searchParams,
  ]);
  const isOwner = salon.role === "owner";
  const listedNotice =
    query.buscador === "visible" || query.buscador === "oculto"
      ? LISTED_NOTICES[query.buscador]
      : null;
  const publicUrl = slug
    ? new URL(bookingPath(salon.defaultLocale, slug), serverEnv().SITE_URL).toString()
    : null;

  return (
    <>
      {listedNotice ? (
        <p className="notice" role="status">
          {t(listedNotice)}
        </p>
      ) : null}
      {query.buscador === "error" ? (
        <p className="notice error" role="alert">
          {t("listedError")}
        </p>
      ) : null}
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
      {/* RF-3D, ADR 0013: cada salón decide si sale en el buscador. Apagado por defecto. */}
      <section className="stack" aria-labelledby="buscador">
        <h2 id="buscador">{t("listedTitle")}</h2>
        <p>{listed ? t("listedOn") : t("listedOff")}</p>
        {isOwner ? (
          <form action={setSalonListed} className="stack">
            <p className="hint">{t("listedHint")}</p>
            <input type="hidden" name="salonId" value={salon.id} />
            <input type="hidden" name="listed" value={listed ? "false" : "true"} />
            <SubmitButton
              label={listed ? t("listedHide") : t("listedShow")}
              pendingLabel={t("listedSaving")}
              className={listed ? "button-secondary" : "button-primary"}
            />
          </form>
        ) : null}
      </section>
    </>
  );
}
