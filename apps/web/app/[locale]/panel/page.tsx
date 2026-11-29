import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { signOut } from "@/server/auth/actions";
import { isPlatformAdminFromProcess } from "@/server/admin/config";
import { requirePanelSession } from "@/server/auth/guard";

export default async function PanelPage() {
  // Sesión verificada en servidor y, para propietarios, MFA (RNF-01).
  const session = await requirePanelSession();
  const t = await getTranslations("panel");
  const tSalon = await getTranslations("salon");
  const tAdmin = await getTranslations("admin");
  // RLS: solo devuelve los salones en los que la persona tiene membership.
  const { data: salons } = await session.supabase.from("salons").select("id, name").order("name");

  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("greeting", { email: session.email })}</p>
      {session.mfaSuggested ? (
        <section className="reminder" aria-labelledby="mfa-reminder-title">
          <h2 id="mfa-reminder-title">{t("mfaReminder.title")}</h2>
          <p>{t("mfaReminder.text")}</p>
          <p>
            <Link className="button-primary" href="/panel/seguridad/activar">
              {t("mfaReminder.cta")}
            </Link>
          </p>
        </section>
      ) : null}
      {salons && salons.length > 0 ? (
        <ul>
          {salons.map((salon) => (
            <li key={salon.id}>
              <Link href={`/panel/salones/${salon.id}`}>{salon.name}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("empty")}</p>
      )}
      <p>
        <Link className="button-primary" href="/panel/salon/nuevo">
          {tSalon("panelCta")}
        </Link>
      </p>
      {isPlatformAdminFromProcess(session.email) ? (
        <p>
          <Link href="/admin">{tAdmin("link")}</Link>
        </p>
      ) : null}
      <form action={signOut}>
        <button className="button-secondary" type="submit">
          {t("signOut")}
        </button>
      </form>
    </>
  );
}
