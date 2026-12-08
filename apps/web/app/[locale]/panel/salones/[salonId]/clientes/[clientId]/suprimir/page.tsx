import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { eraseClient } from "@/server/clients/actions";
import { getClientFile } from "@/server/clients/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("clients");
  return { title: t("eraseMetaTitle") };
}

const ERRORS = ["confirmar", "upcoming", "forbidden", "blocked", "error"] as const;

/** Suprimir los datos de un cliente (RGPD art. 17; RF-60): solo el propietario, con confirmación. */
export default async function EraseClientPage({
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
  const [t, query] = await Promise.all([getTranslations("clients"), searchParams]);
  const raw = Array.isArray(query.error) ? query.error[0] : query.error;
  const error = ERRORS.find((e) => e === raw);
  const back = `/panel/salones/${salon.id}/clientes/${file.id}`;

  if (salon.role !== "owner" || file.erased) {
    return (
      <>
        <p className="breadcrumb">
          <Link href={back}>{t("backToFile")}</Link>
        </p>
        <h1>{t("eraseTitle", { name: file.erased ? t("erasedName") : file.name })}</h1>
        <p>{file.erased ? t("erasedNotice") : t("eraseOwnerOnly")}</p>
      </>
    );
  }

  return (
    <>
      {error ? (
        <p className="notice error" role="alert">
          {error === "confirmar" ? t("errors.confirm") : t(`errors.${error}`)}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={back}>{t("backToFile")}</Link>
      </p>
      <h1>{t("eraseTitle", { name: file.name })}</h1>
      <p>{t("eraseIntro")}</p>
      <p>
        <a className="link-block" href={`/api/clientes/${salon.id}/${file.id}`} download>
          {t("eraseExportFirst")}
        </a>
      </p>
      <form action={eraseClient} className="stack">
        <input type="hidden" name="salonId" value={salon.id} />
        <input type="hidden" name="clientId" value={file.id} />
        <div className="check">
          <input id="confirm" name="confirm" type="checkbox" value="yes" required />
          <label htmlFor="confirm">{t("eraseConfirmLabel")}</label>
        </div>
        <SubmitButton
          label={t("eraseSubmit")}
          pendingLabel={t("saving")}
          className="button-secondary button-danger"
        />
        <Link className="button-secondary" href={back}>
          {t("cancel")}
        </Link>
      </form>
    </>
  );
}
