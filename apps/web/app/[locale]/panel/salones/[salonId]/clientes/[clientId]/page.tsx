import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, timeLabel } from "@/components/booking/format";
import { InfoTip } from "@/components/info-tip";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { addClientNote, deleteClientNote, saveClientNotes } from "@/server/clients/actions";
import { getClientFile } from "@/server/clients/queries";
import { getSalonAccess } from "@/server/salons/queries";
import { CLIENT_NOTES_MAX, formatPhone, Temporal } from "@cortame/core";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("clients");
  return { title: t("fileMetaTitle") };
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

const NOTICES = ["notas", "nota", "notaBorrada", "contacto", "unida", "suprimida"] as const;
const ERRORS = ["notas", "nota", "forbidden", "blocked", "error"] as const;

/**
 * Ficha de un cliente (RF-24): contacto, resumen, notas privadas, notas técnicas con fecha
 * e historial de citas. Los derechos del cliente (RF-60) cuelgan de aquí.
 */
export default async function ClientFilePage({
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
  const [t, tCommon, locale, query] = await Promise.all([
    getTranslations("clients"),
    getTranslations("common"),
    getLocale(),
    searchParams,
  ]);
  const notice = NOTICES.find((n) => n === one(query.aviso));
  const error = ERRORS.find((e) => e === one(query.error));
  const base = `/panel/salones/${salon.id}/clientes`;
  const here = `${base}/${file.id}`;
  const manages = salon.role === "owner" || salon.role === "reception";
  const isOwner = salon.role === "owner";
  const displayName = file.erased ? t("erasedName") : file.name;
  const day = (instant: Temporal.Instant) =>
    localDate(instant, salon.timeZone).toLocaleString(locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  return (
    <>
      {notice ? (
        <p className="notice" role="status">
          {t(`notices.${notice}`)}
        </p>
      ) : null}
      {error ? (
        <p className="notice error" role="alert">
          {t(`errors.${error}`)}
        </p>
      ) : null}
      <p className="breadcrumb">
        <Link href={base}>{t("back")}</Link>
      </p>
      <h1>{displayName}</h1>

      {file.erased ? (
        <p>{t("erasedNotice")}</p>
      ) : (
        <dl className="booking-summary">
          <div>
            <dt>{t("phone")}</dt>
            <dd>
              {file.phone ? (
                <a href={`tel:${file.phone}`} dir="ltr" className="numeric">
                  {formatPhone(file.phone)}
                </a>
              ) : (
                t("noPhone")
              )}
            </dd>
          </div>
          <div>
            <dt>{t("email")}</dt>
            <dd>{file.email ?? t("noEmail")}</dd>
          </div>
          <div>
            <dt>{t("since")}</dt>
            <dd>{day(file.createdAt)}</dd>
          </div>
        </dl>
      )}

      <section aria-labelledby="resumen">
        <h2 id="resumen">{t("summaryTitle")}</h2>
        <dl className="stats">
          <div>
            <dt>{t("visitsLabel")}</dt>
            <dd className="numeric">{file.visits}</dd>
          </div>
          <div>
            <dt>{t("noShowsLabel")}</dt>
            <dd className="numeric">{file.noShows}</dd>
          </div>
          <div>
            <dt>{t("cancellationsLabel")}</dt>
            <dd className="numeric">{file.cancellations}</dd>
          </div>
          <div>
            <dt>{t("nextLabel")}</dt>
            <dd>{file.nextAt ? day(Temporal.Instant.from(file.nextAt)) : t("none")}</dd>
          </div>
        </dl>
      </section>

      {file.erased ? null : (
        <>
          <section className="stack" aria-labelledby="notas">
            <InfoTip label={tCommon("moreInfo")} text={t("notesHint")}>
              <h2 id="notas">{t("notesTitle")}</h2>
            </InfoTip>
            <form action={saveClientNotes} className="stack">
              <input type="hidden" name="salonId" value={salon.id} />
              <input type="hidden" name="clientId" value={file.id} />
              <div className="field">
                <label htmlFor="notes">{t("notesLabel")}</label>
                <textarea
                  id="notes"
                  name="notes"
                  rows={4}
                  maxLength={CLIENT_NOTES_MAX}
                  defaultValue={file.notes ?? ""}
                  aria-invalid={error === "notas" ? true : undefined}
                />
              </div>
              <SubmitButton label={t("notesSave")} pendingLabel={t("saving")} />
            </form>
          </section>

          <section className="stack" aria-labelledby="tecnicas">
            <InfoTip label={tCommon("moreInfo")} text={t("techHint")}>
              <h2 id="tecnicas">{t("techTitle")}</h2>
            </InfoTip>
            <form action={addClientNote} className="stack">
              <input type="hidden" name="salonId" value={salon.id} />
              <input type="hidden" name="clientId" value={file.id} />
              <div className="field">
                <label htmlFor="body">{t("techLabel")}</label>
                <textarea
                  id="body"
                  name="body"
                  rows={3}
                  maxLength={CLIENT_NOTES_MAX}
                  required
                  aria-invalid={error === "nota" ? true : undefined}
                />
              </div>
              <SubmitButton label={t("techAdd")} pendingLabel={t("saving")} />
            </form>
            {file.technicalNotes.length === 0 ? (
              <p>{t("techEmpty")}</p>
            ) : (
              <ul className="appointment-list">
                {file.technicalNotes.map((note) => (
                  <li key={note.id} className="appointment">
                    <span className="appointment-body">
                      <span className="appointment-service">{day(note.createdAt)}</span>
                      <span style={{ whiteSpace: "pre-wrap" }}>{note.body}</span>
                      {note.mine || manages ? (
                        <form action={deleteClientNote}>
                          <input type="hidden" name="salonId" value={salon.id} />
                          <input type="hidden" name="clientId" value={file.id} />
                          <input type="hidden" name="noteId" value={note.id} />
                          <button type="submit" className="button-quiet">
                            <span aria-hidden="true">{t("techDelete")}</span>
                            <span className="visually-hidden">
                              {t("techDeleteLabel", { date: day(note.createdAt) })}
                            </span>
                          </button>
                        </form>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <section aria-labelledby="historial">
        <h2 id="historial">{t("historyTitle")}</h2>
        {file.appointments.length === 0 ? (
          <p>{t("historyEmpty")}</p>
        ) : (
          <ul className="appointment-list">
            {file.appointments.map((a) => (
              <li key={a.id} className="appointment">
                <span className="appointment-time">{timeLabel(a.startsAt, salon.timeZone)}</span>
                <span className="appointment-body">
                  <span className="appointment-service">
                    {day(a.startsAt)} · {a.serviceName}
                  </span>
                  <span>
                    {t(`status.${a.status}`)}
                    {a.staffName ? ` · ${t("with", { staff: a.staffName })}` : ""}
                  </span>
                  <Link href={`/panel/salones/${salon.id}/agenda/cita/${a.id}`}>
                    {t("openAppointment")}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {manages ? (
        <section className="stack" aria-labelledby="datos">
          <h2 id="datos">{t("actionsTitle")}</h2>
          {file.erased ? null : (
            <>
              <p>
                <Link className="button-secondary" href={`${here}/editar`}>
                  {t("edit")}
                </Link>
              </p>
              <p>
                <Link className="button-secondary" href={`${here}/unir`}>
                  {t("merge")}
                </Link>
              </p>
            </>
          )}
          <p>
            <a className="button-secondary" href={`/api/clientes/${salon.id}/${file.id}`} download>
              {t("export")}
            </a>
          </p>
          {isOwner && !file.erased ? (
            <p>
              <Link className="button-secondary button-danger" href={`${here}/suprimir`}>
                {t("erase")}
              </Link>
            </p>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
