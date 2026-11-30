import { Temporal } from "@cortame/core";
import { isLocale } from "@cortame/i18n/locales";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { localDate, timeLabel } from "@/components/booking/format";
import { Link } from "@/i18n/navigation";
import {
  DELAY_MINUTES,
  delayedAppointments,
  messageLinks,
  parseDelay,
} from "@/server/agenda/delay";
import { manageableStaff } from "@/server/agenda/permissions";
import { getAgendaDay } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("delay");
  return { title: t("title") };
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Aviso de retraso (RF-27), sin coste: se eligen los minutos y, para cada cliente que
 * queda hoy, se abre WhatsApp o los mensajes del móvil del salón con el texto ya escrito
 * en el idioma del cliente. Enviarlos de forma automática es de pago (docs/06).
 */
export default async function DelayPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();

  const now = Temporal.Now.instant();
  const [t, raw, day] = await Promise.all([
    getTranslations("delay"),
    searchParams,
    getAgendaDay(session, salon, localDate(now, salon.timeZone)),
  ]);
  const staff = manageableStaff(salon.role, day.staff);
  if (staff.length === 0) notFound();

  const minutes = parseDelay(first(raw.min));
  const chosenStaff = first(raw.profesional);
  const shown =
    staff.length === 1 ? staff : staff.filter((s) => s.id === chosenStaff || !chosenStaff);
  const base = `/panel/salones/${salon.id}/retraso`;
  const staffQuery = staff.length > 1 && chosenStaff ? { profesional: chosenStaff } : {};
  const appointments = minutes
    ? delayedAppointments(day.appointments, new Set(shown.map((s) => s.id)), now)
    : [];
  const staffName = (id: string) => staff.find((s) => s.id === id)?.name ?? "";

  // Cada aviso, en el idioma de la cita del cliente.
  const messages = await Promise.all(
    appointments.map(async (a) => {
      const tClient = await getTranslations({
        locale: isLocale(a.locale) ? a.locale : "es",
        namespace: "delay",
      });
      const text = tClient("message", {
        name: a.clientName,
        salon: salon.name,
        minutes: minutes ?? 0,
        time: timeLabel(a.start, salon.timeZone),
        newTime: timeLabel(a.start.add({ minutes: minutes ?? 0 }), salon.timeZone),
      });
      return { appointment: a, links: a.clientPhone ? messageLinks(a.clientPhone, text) : null };
    }),
  );

  return (
    <div className="agenda delay">
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}`}>{salon.name}</Link>
      </p>
      <h1>{t("title")}</h1>

      {staff.length > 1 ? (
        <nav aria-label={t("whoLabel")}>
          <ul className="chips">
            <li>
              <Link
                className="chip"
                href={{ pathname: base, query: minutes ? { min: String(minutes) } : {} }}
                aria-current={!chosenStaff ? "page" : undefined}
              >
                {t("everyone")}
              </Link>
            </li>
            {staff.map((s) => (
              <li key={s.id}>
                <Link
                  className="chip"
                  href={{
                    pathname: base,
                    query: { profesional: s.id, ...(minutes ? { min: String(minutes) } : {}) },
                  }}
                  aria-current={chosenStaff === s.id ? "page" : undefined}
                >
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <h2>{t("howMuch")}</h2>
      <ul className="delay-minutes">
        {DELAY_MINUTES.map((m) => (
          <li key={m}>
            <Link
              className="time"
              href={{ pathname: base, query: { ...staffQuery, min: String(m) } }}
              aria-current={m === minutes ? "true" : undefined}
            >
              {t("minutes", { minutes: m })}
            </Link>
          </li>
        ))}
      </ul>

      {minutes ? (
        <section aria-labelledby="avisar">
          <h2 id="avisar">{t("whoToTell", { count: messages.length })}</h2>
          {messages.length === 0 ? (
            <p>{t("nobody")}</p>
          ) : (
            <>
              <p className="hint">{t("hint")}</p>
              <ul className="delay-list">
                {messages.map(({ appointment: a, links }) => (
                  <li key={a.id}>
                    <p className="delay-who">
                      <strong>{a.clientName}</strong>{" "}
                      <span className="numeric">
                        {t("shift", {
                          time: timeLabel(a.start, salon.timeZone),
                          newTime: timeLabel(a.start.add({ minutes }), salon.timeZone),
                        })}
                      </span>
                      {staff.length > 1 ? (
                        <> · {t("with", { staff: staffName(a.staffId) })}</>
                      ) : null}
                    </p>
                    {links ? (
                      <div className="delay-actions">
                        <a
                          className="button-primary"
                          href={links.whatsapp}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t("whatsapp", { name: a.clientName })}
                        </a>
                        <a className="button-secondary" href={links.sms}>
                          {t("sms", { name: a.clientName })}
                        </a>
                      </div>
                    ) : (
                      <p className="hint">{t("noPhone")}</p>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
