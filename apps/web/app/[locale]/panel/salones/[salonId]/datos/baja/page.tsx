import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { cancelDeletion, deleteNow, requestDeletion } from "@/server/deletion/actions";
import { getPendingDeletion, hasRecentExport, WAIT_OPTIONS } from "@/server/deletion/queries";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("deletionPage");
  return { title: t("metaTitle") };
}

const NOTICES = z.enum(["pedida", "cancelada"]);
const ERRORS = z.enum(["datos", "exportacion", "permiso", "pedida", "espera", "error"]);

/**
 * Baja del salón (RF-65): descargar los datos, elegir cuántos días de espera, pedir la baja y,
 * mientras espera, cancelarla. Al terminar la espera el salón se borra solo (tarea diaria) o a
 * mano desde aquí. Solo el propietario. Cada baja tiene un justificante público sin datos
 * personales (/baja/<código>).
 */
export default async function DeletionPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<{ aviso?: string; error?: string }>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const query = await searchParams;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const [t, tData, format] = await Promise.all([
    getTranslations("deletionPage"),
    getTranslations("dataPage"),
    getFormatter(),
  ]);
  const base = `/panel/salones/${salon.id}`;

  const header = (
    <>
      <p className="breadcrumb">
        <Link href={`${base}/datos`}>{tData("title")}</Link>
      </p>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
    </>
  );
  if (salon.role !== "owner") {
    return (
      <>
        {header}
        <p className="notice" role="note">
          {t("ownerOnly")}
        </p>
      </>
    );
  }

  const [pending, exported] = await Promise.all([
    getPendingDeletion(session, salon.id),
    hasRecentExport(session, salon.id),
  ]);
  const notice = NOTICES.safeParse(query.aviso);
  const error = ERRORS.safeParse(query.error);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: salon.timeZone,
    });

  return (
    <>
      {header}
      {notice.success ? (
        <p className="notice" role="status">
          {t(`notices.${notice.data}`)}
        </p>
      ) : null}
      {error.success ? (
        <p className="error" role="alert">
          {t(`errors.${error.data}`)}
        </p>
      ) : null}

      {pending ? (
        <section className="stack" aria-labelledby="deletion-pending">
          <h2 id="deletion-pending">{t("pendingTitle")}</h2>
          <p className="notice" role="note">
            {pending.due ? t("pendingDue") : t("pendingText", { date: when(pending.scheduledAt) })}
          </p>
          <h3>{t("receiptTitle")}</h3>
          <p className="hint">{t("receiptHint")}</p>
          <p>
            <Link className="button-secondary" href={`/baja/${pending.receiptId}`}>
              {t("receiptLink")}
            </Link>
          </p>
          <form action={cancelDeletion}>
            <input type="hidden" name="salonId" value={salon.id} />
            <button type="submit" className="button-primary">
              {t("cancel")}
            </button>
          </form>
          {pending.due ? (
            <form action={deleteNow} className="stack">
              <p className="hint">{t("deleteNowHint")}</p>
              <input type="hidden" name="salonId" value={salon.id} />
              <button type="submit" className="button-secondary">
                {t("deleteNow")}
              </button>
            </form>
          ) : null}
        </section>
      ) : (
        <>
          <section className="stack" aria-labelledby="deletion-what">
            <h2 id="deletion-what">{t("whatTitle")}</h2>
            <ol>
              <li>{t("step1")}</li>
              <li>{t("step2")}</li>
              <li>{t("step3")}</li>
            </ol>
            <p className="hint">{t("keepAccount")}</p>
          </section>

          <section className="stack" aria-labelledby="deletion-export">
            <h2 id="deletion-export">{t("exportTitle")}</h2>
            <p role="status">{exported ? t("exportOk") : t("exportMissing")}</p>
            <p>
              <a className="button-secondary" href={`/api/exportar/${salon.id}`} download>
                {t("exportLink")}
              </a>
            </p>
          </section>

          <section className="stack" aria-labelledby="deletion-request">
            <h2 id="deletion-request">{t("requestTitle")}</h2>
            <form action={requestDeletion} className="stack">
              <input type="hidden" name="salonId" value={salon.id} />
              <div className="field">
                <label htmlFor="waitDays">{t("waitLabel")}</label>
                <p className="hint" id="wait-hint">
                  {t("waitHint")}
                </p>
                <select
                  id="waitDays"
                  name="waitDays"
                  defaultValue="14"
                  aria-describedby="wait-hint"
                >
                  {WAIT_OPTIONS.map((days) => (
                    <option key={days} value={days}>
                      {t("waitOption", { days })}
                    </option>
                  ))}
                </select>
              </div>
              <div className="check">
                <input id="confirm" name="confirm" type="checkbox" required />
                <label htmlFor="confirm">{t("confirm")}</label>
              </div>
              <p>
                <button
                  type="submit"
                  className="button-secondary button-danger"
                  disabled={!exported}
                >
                  {t("submit")}
                </button>
              </p>
              {!exported ? <p className="hint">{t("submitBlocked")}</p> : null}
            </form>
          </section>
        </>
      )}
    </>
  );
}
