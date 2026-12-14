import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { SalonPicker } from "@/components/salon-picker";
import { SubmitButton } from "@/components/submit-button";
import { requirePanelSession } from "@/server/auth/guard";
import { LAST_SALON_COOKIE, salonsLastUsedFirst } from "@/server/salons/last-salon";
import { acceptStaffInvitation } from "@/server/staff/invitation-actions";
import { listMyInvitations } from "@/server/staff/invitations";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("panelHome") };
}

export default async function PanelPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Sesión verificada en servidor y, para propietarios, MFA (RNF-01). El menú de la cuenta
  // (administración y cerrar sesión) está en la cabecera.
  const session = await requirePanelSession();
  const t = await getTranslations("panel");
  const tSalon = await getTranslations("salon");
  // RLS: solo devuelve los salones en los que la persona tiene membership.
  const { data: salons } = await session.supabase.from("salons").select("id, name").order("name");
  // RF-06: invitaciones a equipos para el email verificado de esta cuenta.
  const [invitations, { invitacion }, cookieStore] = await Promise.all([
    listMyInvitations(session),
    searchParams,
    cookies(),
  ]);
  // El último salón que se abrió sale primero (ADR 0036).
  const ordered = salonsLastUsedFirst(salons ?? [], cookieStore.get(LAST_SALON_COOKIE)?.value);

  return (
    <>
      {invitacion === "aceptada" ? (
        <p className="notice" role="status">
          {t("accepted")}
        </p>
      ) : invitacion === "error" ? (
        <p className="notice error" role="alert">
          {t("acceptError")}
        </p>
      ) : null}
      <h1>{t("title")}</h1>
      <p>{t("greeting", { email: session.email })}</p>
      {session.mfaSuggested ? (
        <section className="reminder reminder-compact" aria-labelledby="mfa-reminder-title">
          <h2 id="mfa-reminder-title">{t("mfaReminder.title")}</h2>
          <p>{t("mfaReminder.text")}</p>
          <p>
            <Link className="button-secondary" href="/panel/seguridad/activar">
              {t("mfaReminder.cta")}
            </Link>
          </p>
        </section>
      ) : null}
      {invitations.length > 0 ? (
        <section className="reminder stack" aria-labelledby="invitations-title">
          <h2 id="invitations-title">{t("invitesTitle")}</h2>
          {invitations.map((invitation) => (
            <form key={invitation.id} action={acceptStaffInvitation} className="stack">
              <p>{t("invite", { salon: invitation.salonName, staff: invitation.staffName })}</p>
              <input type="hidden" name="invitationId" value={invitation.id} />
              <SubmitButton label={t("accept")} pendingLabel={t("accepting")} />
            </form>
          ))}
        </section>
      ) : null}
      {ordered.length > 0 ? <SalonPicker salons={ordered} /> : <p>{t("empty")}</p>}
      <p className="panel-actions">
        <Link className="button-primary" href="/panel/salon/nuevo">
          {tSalon("panelCta")}
        </Link>
      </p>
    </>
  );
}
