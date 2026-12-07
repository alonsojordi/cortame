import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InfoTip } from "@/components/info-tip";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { updateClientContact } from "@/server/clients/actions";
import { getClientFile } from "@/server/clients/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("clients");
  return { title: t("editTitle") };
}

const ERRORS = [
  "name",
  "phone",
  "email",
  "contact",
  "phoneTaken",
  "forbidden",
  "blocked",
  "error",
] as const;

/** Editar el contacto de una ficha (RF-24; RGPD art. 16). Recepción y propietario. */
export default async function EditClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string; clientId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId, clientId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const file = await getClientFile(session, salon.id, clientId);
  if (!file) notFound();
  const [t, tCommon, query] = await Promise.all([
    getTranslations("clients"),
    getTranslations("common"),
    searchParams,
  ]);
  const raw = Array.isArray(query.error) ? query.error[0] : query.error;
  const error = ERRORS.find((e) => e === raw);
  const back = `/panel/salones/${salon.id}/clientes/${file.id}`;

  if (salon.role === "staff" || file.erased) {
    return (
      <>
        <p className="breadcrumb">
          <Link href={back}>{t("backToFile")}</Link>
        </p>
        <h1>{t("editTitle")}</h1>
        <p>{file.erased ? t("erasedNotice") : t("errors.forbidden")}</p>
      </>
    );
  }

  return (
    <>
      {error ? (
        <p className="notice error" role="alert">
          {t(`errors.${error}`)}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={back}>{t("backToFile")}</Link>
      </p>
      <InfoTip label={tCommon("moreInfo")} text={t("editHint")}>
        <h1>{t("editTitle")}</h1>
      </InfoTip>
      <p className="hint">{t("contactHint")}</p>
      <form action={updateClientContact} className="stack">
        <input type="hidden" name="salonId" value={salon.id} />
        <input type="hidden" name="clientId" value={file.id} />
        <div className="field">
          <label htmlFor="name">{t("fieldName")}</label>
          <input
            id="name"
            name="name"
            type="text"
            required
            maxLength={80}
            autoComplete="off"
            defaultValue={file.name}
            aria-invalid={error === "name" ? true : undefined}
          />
        </div>
        <div className="field">
          <label htmlFor="phone">{t("fieldPhone")}</label>
          <input
            id="phone"
            name="phone"
            type="tel"
            maxLength={30}
            autoComplete="off"
            dir="ltr"
            defaultValue={file.phone ?? ""}
            aria-invalid={
              error === "phone" || error === "phoneTaken" || error === "contact" ? true : undefined
            }
          />
        </div>
        <div className="field">
          <label htmlFor="email">{t("fieldEmail")}</label>
          <input
            id="email"
            name="email"
            type="email"
            maxLength={254}
            autoComplete="off"
            defaultValue={file.email ?? ""}
            aria-invalid={error === "email" ? true : undefined}
          />
        </div>
        <SubmitButton label={t("editSave")} pendingLabel={t("saving")} />
        <Link className="button-secondary" href={back}>
          {t("cancel")}
        </Link>
      </form>
    </>
  );
}
