import { BOOKING_ORIGINS, ORIGIN_PARAM_FOR } from "@cortame/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { InfoTip } from "@/components/info-tip";
import { QrCode } from "@/components/qr-code";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { bookingPath } from "@/server/booking/paths";
import { serverEnv } from "@/server/env";
import { getSalonAccess } from "@/server/salons/queries";
import { markShared } from "@/server/salons/setup-actions";
import { getSalonIdentity, getVisitStats } from "@/server/share/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("share");
  return { title: t("metaTitle") };
}

const CHANNELS = ["general", "instagram", "google", "whatsapp"] as const;

/**
 * Compartir (RF-30, RF-3A): el enlace listo para cada sitio, el QR, el cartel para imprimir y
 * de dónde llegan las visitas. Todo se genera en el servidor, sin servicios externos.
 */
export default async function SharePage({ params }: { params: Promise<{ salonId: string }> }) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const identity = await getSalonIdentity(session, salon.id);
  if (!identity) notFound();

  const isOwner = salon.role === "owner";
  const [t, tCommon, stats] = await Promise.all([
    getTranslations("share"),
    getTranslations("common"),
    isOwner ? getVisitStats(session, salon.id, salon.timeZone) : Promise.resolve(null),
  ]);
  const site = serverEnv().SITE_URL;
  const urlFor = (channel: (typeof CHANNELS)[number]) =>
    new URL(
      bookingPath(
        salon.defaultLocale,
        identity.slug,
        channel === "general" ? {} : { o: ORIGIN_PARAM_FOR[channel] },
      ),
      site,
    ).toString();
  const qrUrl = new URL(
    bookingPath(salon.defaultLocale, identity.slug, { o: ORIGIN_PARAM_FOR.poster }),
    site,
  ).toString();
  const base = `/panel/salones/${salon.id}`;
  const total = stats ? BOOKING_ORIGINS.reduce((sum, o) => sum + stats[o], 0) : 0;

  return (
    <>
      <p className="breadcrumb">
        <Link href={base}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>

      <section className="stack share-section" aria-labelledby="share-links">
        <InfoTip label={tCommon("moreInfo")} text={t("linkHint")}>
          <h2 id="share-links">{t("linkTitle")}</h2>
        </InfoTip>
        <ul className="share-list">
          {CHANNELS.map((channel) => {
            const url = urlFor(channel);
            return (
              <li key={channel}>
                <span className="share-channel">{t(`channel.${channel}`)}</span>
                <CopyLink
                  url={url}
                  label={t("copy", { channel: t(`channel.${channel}`) })}
                  visibleLabel={t("copyShort")}
                  copiedLabel={t("copiedShort")}
                  onCopy={isOwner ? markShared.bind(null, salon.id) : undefined}
                />
              </li>
            );
          })}
        </ul>
        <p>
          <Link className="link-block" href="/ayuda/enlace-google">
            {t("helpLink")}
          </Link>
        </p>
      </section>

      <section className="stack share-section" aria-labelledby="share-qr">
        <InfoTip label={tCommon("moreInfo")} text={t("qrHint")}>
          <h2 id="share-qr">{t("qrTitle")}</h2>
        </InfoTip>
        <QrCode url={qrUrl} label={t("qrAlt", { salon: salon.name })} />
        <p>
          <a className="button-secondary" href={`/api/qr/${salon.id}`} download>
            {t("qrDownload")}
          </a>
        </p>
      </section>

      <section className="stack share-section" aria-labelledby="share-poster">
        <InfoTip label={tCommon("moreInfo")} text={t("posterHint")}>
          <h2 id="share-poster">{t("posterTitle")}</h2>
        </InfoTip>
        <div className="share-actions">
          <a className="button-primary" href={`/api/cartel/${salon.id}/a4`} download>
            {t("posterA4")}
          </a>
          <a className="button-secondary" href={`/api/cartel/${salon.id}/a5`} download>
            {t("posterA5")}
          </a>
        </div>
      </section>

      {stats ? (
        <section className="stack share-section" aria-labelledby="share-stats">
          <InfoTip label={tCommon("moreInfo")} text={t("statsHint")}>
            <h2 id="share-stats">{t("statsTitle")}</h2>
          </InfoTip>
          {total === 0 ? (
            <p>{t("statsEmpty")}</p>
          ) : (
            <ul className="visit-list" aria-label={t("statsTitle")}>
              {BOOKING_ORIGINS.filter((o) => stats[o] > 0).map((origin) => (
                <li key={origin}>
                  <span>{t(`origin.${origin}`)}</span>
                  <span className="numeric">{t("visits", { count: stats[origin] })}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {isOwner ? (
        <p>
          <Link className="link-block" href={`${base}/identidad`}>
            {t("identityLink")}
          </Link>
        </p>
      ) : null}
    </>
  );
}
