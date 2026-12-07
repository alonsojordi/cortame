import { SALON_KINDS, activeMinutes, totalMinutes } from "@cortame/core";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { applyServiceTemplate } from "@/server/services/actions";
import { listServices } from "@/server/services/queries";

export default async function ServicesPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();

  const [t, format, services, query] = await Promise.all([
    getTranslations("services"),
    getFormatter(),
    listServices(session, salon.id),
    searchParams,
  ]);
  const isOwner = salon.role === "owner";
  const notice =
    query.plantilla === "1"
      ? t("templateApplied")
      : query.guardado === "1"
        ? t("saved")
        : query.eliminado === "1"
          ? t("deleted")
          : query.oculto === "1"
            ? t("archived")
            : query.error === "1"
              ? t("deleteError")
              : null;
  const euros = (cents: number) =>
    format.number(cents / 100, { style: "currency", currency: "EUR" });

  return (
    <>
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}`}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>

      {isOwner ? (
        <p>
          <Link className="button-primary" href={`/panel/salones/${salon.id}/servicios/nuevo`}>
            {t("new")}
          </Link>
        </p>
      ) : (
        <p>{t("readOnly")}</p>
      )}

      {services.length === 0 ? (
        <>
          <p>{t("empty")}</p>
          {isOwner ? (
            <section aria-labelledby="templates-title" className="stack">
              <h2 id="templates-title">{t("templatesTitle")}</h2>
              {SALON_KINDS.map((kind) => (
                <form key={kind} action={applyServiceTemplate}>
                  <input type="hidden" name="salonId" value={salon.id} />
                  <input type="hidden" name="kind" value={kind} />
                  <button className="button-secondary" type="submit">
                    {t("applyTemplate", { kind: t(`kinds.${kind}`) })}
                  </button>
                </form>
              ))}
            </section>
          ) : null}
        </>
      ) : (
        <ul className="service-list">
          {services.map((service) => {
            // Lo que ve el cliente al reservar; el margen de limpieza se añade aparte (RF-13).
            const total = totalMinutes(service.phases, 0);
            const busy = activeMinutes(service.phases);
            const hasProcessing = service.phases.some((p) => p.kind === "processing");
            const price =
              service.priceCents === null
                ? t("noPrice")
                : service.priceFrom
                  ? t("priceFrom", { price: euros(service.priceCents) })
                  : euros(service.priceCents);
            return (
              <li key={service.id}>
                <p className="service-name">
                  <span>{service.name}</span>
                  {isOwner ? (
                    <span className="service-actions">
                      <Link
                        href={`/panel/salones/${salon.id}/servicios/${service.id}`}
                        aria-label={t("edit", { name: service.name })}
                      >
                        {t("editShort")}
                      </Link>
                      <Link
                        href={`/panel/salones/${salon.id}/servicios/${service.id}/eliminar`}
                        aria-label={t("delete", { name: service.name })}
                      >
                        {t("deleteShort")}
                      </Link>
                    </span>
                  ) : null}
                </p>
                <p className="service-meta">
                  <span className="numeric">
                    {hasProcessing
                      ? t("durationWithProcessing", { minutes: total, active: busy })
                      : t("duration", { minutes: total })}
                  </span>
                  {service.bufferMinutes > 0 ? (
                    <span className="numeric">
                      {t("buffer", { minutes: service.bufferMinutes })}
                    </span>
                  ) : null}
                  <span>{price}</span>
                  {service.category ? <span>{service.category}</span> : null}
                  {!service.onlineBookable ? <span>{t("internal")}</span> : null}
                  {!service.active ? <span>{t("inactive")}</span> : null}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
