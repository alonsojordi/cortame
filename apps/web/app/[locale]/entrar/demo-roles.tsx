import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { signInAsDemo } from "@/server/demo/actions";
import type { DemoDirectory } from "@/server/demo/directory";

/**
 * Probar Cortame sin registrarse (ADR 0012), solo en la web de prueba: como cliente (la
 * reserva pública no pide cuenta), como gestor de las dos peluquerías demo o como
 * administrador, que solo ve la demo. Las cuentas son compartidas y se restablecen.
 */
export async function DemoRoles({ directory }: { directory: DemoDirectory }) {
  const t = await getTranslations("demo");
  return (
    <section aria-labelledby="demo-title" className="demo">
      <h2 id="demo-title">{t("title")}</h2>
      <p>{t("intro")}</p>
      <ul className="demo-roles">
        <li className="demo-role">
          <h3 id="demo-client">{t("client.title")}</h3>
          <p className="hint">{t("client.hint")}</p>
          <ul className="demo-salons" aria-labelledby="demo-client">
            {directory.salons.map((salon) => (
              <li key={salon.slug}>
                <Link className="button-secondary" href={`/s/${salon.slug}`}>
                  {t("client.book", { salon: salon.name })}
                </Link>
              </li>
            ))}
          </ul>
        </li>
        <li className="demo-role">
          <h3>{t("manager.title")}</h3>
          <p className="hint">{t("manager.hint")}</p>
          <form action={signInAsDemo}>
            <input type="hidden" name="role" value="manager" />
            <button className="button-primary" type="submit">
              {t("manager.button")}
            </button>
          </form>
        </li>
        <li className="demo-role">
          <h3>{t("admin.title")}</h3>
          <p className="hint">{t("admin.hint")}</p>
          <form action={signInAsDemo}>
            <input type="hidden" name="role" value="admin" />
            <button className="button-secondary" type="submit">
              {t("admin.button")}
            </button>
          </form>
        </li>
      </ul>
      <p className="hint">{t("reset")}</p>
    </section>
  );
}
