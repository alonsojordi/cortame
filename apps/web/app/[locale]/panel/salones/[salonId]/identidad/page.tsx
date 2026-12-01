import { CANCELLATION_POLICY_MAX } from "@cortame/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { removeSalonImage, saveSalonProfile, uploadSalonImage } from "@/server/share/actions";
import { mediaUrl } from "@/server/share/media";
import { getSalonIdentity, type SalonIdentity } from "@/server/share/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("identity");
  return { title: t("metaTitle") };
}

type Query = Record<string, string | string[] | undefined>;

const SAVED = ["perfil", "logo", "cover", "quitado-logo", "quitado-cover"] as const;
const ERRORS = [
  "instagram",
  "politica",
  "guardar",
  "alt",
  "archivo",
  "tamano",
  "tipo",
  "corrupto",
] as const;

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Identidad de la página del salón: logotipo, portada, Instagram y cancelación (RF-30, RF-3C). */
export default async function IdentityPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Query>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const identity = await getSalonIdentity(session, salon.id);
  if (!identity) notFound();
  const [t, query] = await Promise.all([getTranslations("identity"), searchParams]);

  const saved = SAVED.find((s) => s === one(query.guardado));
  // «error=alt-logo» → el error es «alt» y es del formulario del logotipo.
  const [errorCode, errorKind] = (one(query.error) ?? "").split("-");
  const error = ERRORS.find((e) => e === errorCode);
  const base = `/panel/salones/${salon.id}`;

  if (salon.role !== "owner") {
    return (
      <>
        <h1>{t("title")}</h1>
        <p>{t("forbidden")}</p>
      </>
    );
  }

  return (
    <>
      {saved ? (
        <p className="notice" role="status">
          {t(`saved.${saved}`)}
        </p>
      ) : null}
      {error ? (
        <p className="notice error" role="alert">
          {t(`errors.${error}`)}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={base}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>

      <section className="stack" aria-labelledby="identity-profile">
        <h2 id="identity-profile">{t("profileTitle")}</h2>
        <form action={saveSalonProfile} className="stack">
          <input type="hidden" name="salonId" value={salon.id} />
          <div className="field">
            <label htmlFor="instagram">{t("instagramLabel")}</label>
            <input
              id="instagram"
              name="instagram"
              type="text"
              maxLength={80}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={identity.instagram ?? ""}
              aria-describedby="instagram-hint"
              aria-invalid={error === "instagram" ? true : undefined}
            />
            <p id="instagram-hint" className="hint">
              {t("instagramHint")}
            </p>
          </div>
          <div className="field">
            <label htmlFor="cancellationPolicy">{t("policyLabel")}</label>
            <textarea
              id="cancellationPolicy"
              name="cancellationPolicy"
              maxLength={CANCELLATION_POLICY_MAX}
              rows={4}
              defaultValue={identity.cancellationPolicy ?? ""}
              aria-describedby="policy-hint"
              aria-invalid={error === "politica" ? true : undefined}
            />
            <p id="policy-hint" className="hint">
              {t("policyHint")}
            </p>
          </div>
          <SubmitButton
            label={t("saveProfile")}
            pendingLabel={t("saveProfile")}
            className="button-primary"
          />
        </form>
      </section>

      <ImageSection
        kind="logo"
        title={t("logoTitle")}
        salonId={salon.id}
        slug={identity.slug}
        image={identity.logo}
        failed={errorKind === "logo" ? error : undefined}
        t={t}
      />
      <ImageSection
        kind="cover"
        title={t("coverTitle")}
        salonId={salon.id}
        slug={identity.slug}
        image={identity.cover}
        failed={errorKind === "cover" ? error : undefined}
        t={t}
      />
    </>
  );
}

type T = Awaited<ReturnType<typeof getTranslations<"identity">>>;

function ImageSection({
  kind,
  title,
  salonId,
  slug,
  image,
  failed,
  t,
}: {
  kind: "logo" | "cover";
  title: string;
  salonId: string;
  slug: string;
  image: SalonIdentity["logo"];
  failed: string | undefined;
  t: T;
}) {
  const altInvalid = failed === "alt";
  const fileInvalid =
    failed === "archivo" || failed === "tamano" || failed === "tipo" || failed === "corrupto";
  return (
    <section className="stack" aria-labelledby={`identity-${kind}`}>
      <h2 id={`identity-${kind}`}>{title}</h2>
      {image ? (
        <figure className="stack">
          {/* Imagen ya reducida y servida desde nuestro dominio. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="image-current"
            src={mediaUrl(slug, kind, image.path)}
            alt={t("previewAlt")}
            width={kind === "logo" ? 160 : 400}
            height={kind === "logo" ? 160 : 200}
          />
          <figcaption className="hint">
            {t("current")}: {image.alt}
          </figcaption>
        </figure>
      ) : null}
      <form action={uploadSalonImage} className="stack" encType="multipart/form-data">
        <input type="hidden" name="salonId" value={salonId} />
        <input type="hidden" name="kind" value={kind} />
        <div className="field">
          <label htmlFor={`${kind}-file`}>{t("fileLabel")}</label>
          <input
            id={`${kind}-file`}
            name="file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
            aria-describedby={`${kind}-image-hint`}
            aria-invalid={fileInvalid ? true : undefined}
          />
          <p id={`${kind}-image-hint`} className="hint">
            {t("imageHint")}
          </p>
        </div>
        <div className="field">
          <label htmlFor={`${kind}-alt`}>{t("altLabel")}</label>
          <input
            id={`${kind}-alt`}
            name="alt"
            type="text"
            required
            minLength={3}
            maxLength={160}
            autoComplete="off"
            defaultValue={image?.alt ?? ""}
            aria-describedby={`${kind}-alt-hint`}
            aria-invalid={altInvalid ? true : undefined}
          />
          <p id={`${kind}-alt-hint`} className="hint">
            {t("altHint")}
          </p>
        </div>
        <SubmitButton
          label={image ? t("replace") : t("upload")}
          pendingLabel={image ? t("replace") : t("upload")}
          className="button-primary"
        />
      </form>
      {image ? (
        <form action={removeSalonImage}>
          <input type="hidden" name="salonId" value={salonId} />
          <input type="hidden" name="kind" value={kind} />
          <button type="submit" className="button-secondary">
            {t("remove")}
          </button>
        </form>
      ) : null}
    </section>
  );
}
