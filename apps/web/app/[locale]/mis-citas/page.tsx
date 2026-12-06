import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { localDate, longDate, timeLabel } from "@/components/booking/format";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { forgetMyAppointments } from "@/server/manage/actions";
import { getMyAppointments, type MyAppointment } from "@/server/manage/my-appointments";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myAppointments");
  // Es una página personal: que ningún buscador la guarde.
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * «Mis citas» (ADR 0031): las citas reservadas desde este dispositivo, sin cuenta. La lista
 * sale de una cookie con los enlaces de gestión; cada cita lleva a su página (RF-35), donde
 * se cambia, se cancela o se repite. Todo en el servidor: sin JavaScript también funciona.
 */
export default async function MyAppointmentsPage() {
  const [t, tm, locale, { upcoming, earlier }] = await Promise.all([
    getTranslations("myAppointments"),
    getTranslations("manage"),
    getLocale(),
    getMyAppointments(),
  ]);

  function row(a: MyAppointment) {
    const { timeZone } = a.salon;
    const when = `${longDate(localDate(a.startsAt, timeZone), locale)}, ${timeLabel(a.startsAt, timeZone)}`;
    return (
      <li key={a.token}>
        <Link className="choice" href={`/cita/${a.token}`}>
          <span className="choice-name">{a.salon.name}</span>
          <span>
            {when} · {a.serviceName}
            {a.state === "cancelled" ? ` · ${t("cancelled")}` : ""}
          </span>
        </Link>
      </li>
    );
  }

  const none = upcoming.length === 0 && earlier.length === 0;

  return (
    <div className="stack">
      <h1>{t("title")}</h1>
      {none ? (
        <>
          <p role="status">{t("empty")}</p>
          <p>
            <Link className="button-primary" href="/peluquerias">
              {t("findSalon")}
            </Link>
          </p>
        </>
      ) : (
        <>
          <section aria-labelledby="proximas" className="stack">
            <h2 id="proximas">{t("upcoming")}</h2>
            {upcoming.length === 0 ? (
              <p>{t("noUpcoming")}</p>
            ) : (
              <ul className="choice-list">{upcoming.map((a) => row(a))}</ul>
            )}
          </section>
          {earlier.length > 0 ? (
            <section aria-labelledby="anteriores" className="stack">
              <h2 id="anteriores">{t("earlier")}</h2>
              <p className="hint">{t("earlierHint", { repeat: tm("repeat") })}</p>
              <ul className="choice-list">{earlier.map((a) => row(a))}</ul>
            </section>
          ) : null}
          <p className="hint">{t("deviceHint")}</p>
          <form action={forgetMyAppointments}>
            <SubmitButton
              className="button-secondary"
              label={t("forget")}
              pendingLabel={t("forgetting")}
            />
          </form>
        </>
      )}
    </div>
  );
}
