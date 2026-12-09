import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, timeLabel } from "@/components/booking/format";
import { HistoryMore } from "@/components/clients/history-more";
import { InfoTip } from "@/components/info-tip";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { addClientNote, deleteClientNote, saveClientNotes } from "@/server/clients/actions";
import { getClientFile, type ClientAppointmentRow } from "@/server/clients/queries";
import { getSalonAccess } from "@/server/salons/queries";
import { CLIENT_NOTES_MAX, formatPhone, type Temporal, whatsappUrl } from "@cortame/core";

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
  const raw = await searchParams;
  const file = await getClientFile(session, salon.id, clientId, {
    allUpcoming: one(raw.proximas) === "todas",
  });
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

  const when = (instant: Temporal.Instant) =>
    localDate(instant, salon.timeZone).toLocaleString(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  const whatsapp = file.phone ? whatsappUrl(file.phone) : null;
  const nextUp = file.upcoming[0];
  const latestNote = file.technicalNotes[0];
  const olderNotes = file.technicalNotes.slice(1);
  const row = (a: ClientAppointmentRow) => (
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
        <Link href={`/panel/salones/${salon.id}/agenda/cita/${a.id}`}>{t("openAppointment")}</Link>
      </span>
    </li>
  );
  const noteForm = (
    <form action={addClientNote} className="stack">
      <input type="hidden" name="salonId" value={salon.id} />
      <input type="hidden" name="clientId" value={file.id} />
      <div className="field">
        <label htmlFor="body" className="visually-hidden">
          {t("techLabel")}
        </label>
        <textarea
          id="body"
          name="body"
          rows={3}
          maxLength={CLIENT_NOTES_MAX}
          required
          aria-invalid={error === "nota" ? true : undefined}
        />
      </div>
      <SubmitButton label={t("techSave")} pendingLabel={t("saving")} />
    </form>
  );
  const noteItem = (note: (typeof file.technicalNotes)[number]) => (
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
  );
  const notesForm = (
    <form action={saveClientNotes} className="stack">
      <input type="hidden" name="salonId" value={salon.id} />
      <input type="hidden" name="clientId" value={file.id} />
      <div className="field">
        <label htmlFor="notes" className="visually-hidden">
          {t("notesLabel")}
        </label>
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
  );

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
      <div className="client-head">
        <h1>{displayName}</h1>
        {manages && !file.erased ? (
          <Link className="button-secondary" href={`${here}/editar`}>
            {t("edit")}
          </Link>
        ) : null}
      </div>

      {file.erased ? (
        <p>{t("erasedNotice")}</p>
      ) : (
        <>
          {file.phone ? (
            <>
              <p dir="ltr" className="client-phone numeric" data-testid="client-phone">
                {formatPhone(file.phone)}
              </p>
              <div className="manage-actions">
                <a
                  className="button-primary"
                  href={`tel:${file.phone}`}
                  aria-label={t("callLabel", { name: file.name })}
                >
                  {t("call")}
                </a>
                {whatsapp ? (
                  <a
                    className="button-secondary"
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("whatsappLabel", { name: file.name })}
                  >
                    {t("whatsapp")}
                  </a>
                ) : null}
              </div>
            </>
          ) : (
            <p>{t("noPhone")}</p>
          )}
          {file.email ? <p>{file.email}</p> : null}
        </>
      )}

      <p className="client-summary">
        {t("visits", { count: file.visits })} · {t("noShows", { count: file.noShows })} ·{" "}
        {t("cancellationsCount", { count: file.cancellations })}
        <br />
        {t("sinceDate", { date: day(file.since) })}
      </p>
      {nextUp ? (
        <p>
          <Link href={`/panel/salones/${salon.id}/agenda/cita/${nextUp.id}`}>
            {t("nextLine", {
              date: when(nextUp.startsAt),
              time: timeLabel(nextUp.startsAt, salon.timeZone),
            })}
          </Link>
        </p>
      ) : null}

      {file.upcoming.length > 0 ? (
        <section aria-labelledby="proximas">
          <h2 id="proximas">{t("upcomingTitle")}</h2>
          <ul className="appointment-list">{file.upcoming.map(row)}</ul>
          {file.upcomingMore ? (
            <p>
              <Link
                className="button-secondary"
                href={{ pathname: here, query: { proximas: "todas" } }}
              >
                {t("viewAll")}
              </Link>
            </p>
          ) : null}
        </section>
      ) : null}

      {file.erased ? null : (
        <>
          <section className="stack" aria-labelledby="notas">
            <InfoTip label={tCommon("moreInfo")} text={t("notesHint")}>
              <h2 id="notas">{t("notesTitle")}</h2>
            </InfoTip>
            {file.notes ? (
              notesForm
            ) : (
              <details className="fold" open={error === "notas" ? true : undefined}>
                <summary>{t("notesAdd")}</summary>
                {notesForm}
              </details>
            )}
          </section>

          <section className="stack" aria-labelledby="tecnicas">
            <InfoTip label={tCommon("moreInfo")} text={t("techHint")}>
              <h2 id="tecnicas">{t("techTitle")}</h2>
            </InfoTip>
            {latestNote ? (
              <ul className="appointment-list">{noteItem(latestNote)}</ul>
            ) : (
              <p>{t("techEmpty")}</p>
            )}
            <details className="fold" open={error === "nota" ? true : undefined}>
              <summary>{t("techOpen")}</summary>
              {noteForm}
            </details>
            {olderNotes.length > 0 ? (
              <details className="fold">
                <summary>{t("techOlder", { count: olderNotes.length })}</summary>
                <ul className="appointment-list">{olderNotes.map(noteItem)}</ul>
              </details>
            ) : null}
          </section>
        </>
      )}

      <section aria-labelledby="historial">
        <h2 id="historial">{t("historyTitle")}</h2>
        {file.history.length === 0 ? (
          <p>{t("historyEmpty")}</p>
        ) : (
          <ul className="appointment-list">{file.history.map(row)}</ul>
        )}
        {file.historyNext ? (
          <HistoryMore
            salonId={salon.id}
            clientId={file.id}
            initialCursor={file.historyNext}
            moreLabel={t("historyMore")}
            errorLabel={t("errors.error")}
          />
        ) : null}
      </section>

      {manages ? (
        <details className="fold client-data">
          <summary>{t("actionsTitle")}</summary>
          <div className="stack">
            {file.erased ? null : (
              <p>
                <Link className="button-secondary" href={`${here}/unir`}>
                  {t("merge")}
                </Link>
              </p>
            )}
            <p>
              <a
                className="button-secondary"
                href={`/api/clientes/${salon.id}/${file.id}`}
                download
              >
                {t("export")}
              </a>
            </p>
            {isOwner && !file.erased ? (
              <div className="client-erase">
                <p>{t("eraseIntro")}</p>
                <Link className="button-secondary button-danger" href={`${here}/suprimir`}>
                  {t("erase")}
                </Link>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}
    </>
  );
}
