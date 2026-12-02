import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { mergeClients } from "@/server/clients/actions";
import { getClientFile, listClients } from "@/server/clients/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("clients");
  return { title: t("mergeTitle") };
}

const ERRORS = ["forbidden", "blocked", "error"] as const;

/** Unir dos fichas duplicadas (RF-24), con una pantalla de confirmación. */
export default async function MergeClientsPage({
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
  const [t, query, { items }] = await Promise.all([
    getTranslations("clients"),
    searchParams,
    listClients(session, salon.id),
  ]);
  const raw = Array.isArray(query.error) ? query.error[0] : query.error;
  const error = ERRORS.find((e) => e === raw);
  const back = `/panel/salones/${salon.id}/clientes/${file.id}`;
  const others = items.filter((c) => c.id !== file.id && !c.erased);

  if (salon.role === "staff" || file.erased) {
    return (
      <>
        <p className="breadcrumb">
          <Link href={back}>{t("backToFile")}</Link>
        </p>
        <h1>{t("mergeTitle")}</h1>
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
      <h1>{t("mergeTitle")}</h1>
      <p>{t("mergeIntro", { name: file.name })}</p>
      {others.length === 0 ? (
        <p>{t("mergeNoOthers")}</p>
      ) : (
        <form action={mergeClients} className="stack">
          <input type="hidden" name="salonId" value={salon.id} />
          <input type="hidden" name="clientId" value={file.id} />
          <div className="field">
            <label htmlFor="removeId">{t("mergeSelect")}</label>
            <select id="removeId" name="removeId" required defaultValue="">
              <option value="" disabled>
                {t("mergeChoose")}
              </option>
              {others.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.phone ?? t("noPhone")}
                </option>
              ))}
            </select>
          </div>
          <p className="hint">{t("mergeWarn")}</p>
          <SubmitButton label={t("mergeConfirm")} pendingLabel={t("saving")} />
          <Link className="button-secondary" href={back}>
            {t("cancel")}
          </Link>
        </form>
      )}
    </>
  );
}
