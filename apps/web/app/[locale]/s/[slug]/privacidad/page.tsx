import { formatPhone } from "@cortame/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { getBookingSalon } from "@/server/booking/queries";
import { isTestModeFromProcess } from "@/server/env/test-mode";
import { NumericText } from "@/components/numeric-text";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return { title: t("title") };
}

/**
 * Información de privacidad de la reserva (RF-33). Segunda capa de la información que
 * exige el artículo 13 del RGPD, como permite el artículo 11 de la LOPDGDD. La primera capa
 * está junto a la casilla del formulario. Borrador pendiente de revisión jurídica (ADR 0018).
 */
export default async function BookingPrivacyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const salon = await getBookingSalon(slug);
  if (!salon) notFound();
  const t = await getTranslations("privacy");
  const tl = await getTranslations("legal");
  const sections = ["who", "what", "basis", "recipients", "time", "rights"] as const;

  return (
    <article className="legal">
      <h1>{t("title")}</h1>
      <p className="notice" role="note">
        {t("draft")}
      </p>
      {isTestModeFromProcess() ? (
        <p className="notice" role="note">
          {t("testNotice")}
        </p>
      ) : null}
      <p>
        <strong>{salon.name}</strong>
        {salon.address ? (
          <>
            , <NumericText text={salon.address} />
          </>
        ) : (
          ""
        )}
        {salon.phone ? (
          <>
            , <span className="numeric-inline">{formatPhone(salon.phone)}</span>
          </>
        ) : (
          ""
        )}
      </p>
      {sections.map((key) => (
        <section key={key}>
          <h2>{t(key)}</h2>
          <p>{t(`${key}Text`)}</p>
        </section>
      ))}
      <section>
        <h2>{t("more")}</h2>
        <p>{t("moreText")}</p>
        <ul className="link-list">
          <li>
            <Link className="link-block" href="/privacidad">
              {tl("accountNoticeLink")}
            </Link>
          </li>
          <li>
            <Link className="link-block" href="/contrato-encargo">
              {tl("agreement")}
            </Link>
          </li>
        </ul>
      </section>
      <p>
        <Link className="link-block" href={`/s/${salon.slug}`}>
          {t("back")}
        </Link>
      </p>
    </article>
  );
}
