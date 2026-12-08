import { PROCESSING_AGREEMENT_VERSION, Temporal } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { acceptProcessingAgreement } from "@/server/legal/actions";
import { getAcceptedAgreement } from "@/server/legal/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agreement");
  return { title: t("title") };
}

/**
 * Contrato de encargo del salón (RGPD art. 28, RNF-52, ADR 0018): qué versión aceptó y
 * cuándo, o el botón para aceptarla. Solo para el propietario: para el resto, 404.
 */
export default async function SalonAgreementPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon || salon.role !== "owner") notFound();
  const [t, locale, accepted, query] = await Promise.all([
    getTranslations("agreement"),
    getLocale(),
    getAcceptedAgreement(session, salon.id),
    searchParams,
  ]);
  const aviso = Array.isArray(query.aviso) ? query.aviso[0] : query.aviso;
  // La fecha, en la zona horaria del salón (ADR 0008).
  const acceptedOn = accepted
    ? Temporal.Instant.from(accepted.acceptedAt)
        .toZonedDateTimeISO(salon.timeZone)
        .toPlainDate()
        .toLocaleString(locale, { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <div className="stack">
      {aviso === "aceptado" && accepted ? (
        <p className="notice" role="status">
          {t("acceptedNotice")}
        </p>
      ) : null}
      {aviso === "error" ? (
        <p className="notice error" role="alert">
          {t("error")}
        </p>
      ) : null}
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      {accepted && acceptedOn ? (
        <p>{t("accepted", { date: acceptedOn, version: accepted.version })}</p>
      ) : (
        <p>{t("pending")}</p>
      )}
      <p>
        <Link className="link-block" href="/contrato-encargo">
          {t("read")}
        </Link>
      </p>
      {accepted ? null : (
        <form action={acceptProcessingAgreement}>
          <input type="hidden" name="salonId" value={salon.id} />
          <input type="hidden" name="version" value={PROCESSING_AGREEMENT_VERSION} />
          <SubmitButton label={t("accept")} pendingLabel={t("accepting")} />
        </form>
      )}
    </div>
  );
}
