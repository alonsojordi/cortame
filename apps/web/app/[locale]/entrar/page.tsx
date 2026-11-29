import { getTranslations } from "next-intl/server";
import { signInAsTestUser } from "@/server/auth/actions";
import { testLoginConfigFromProcess } from "@/server/auth/test-login-config";
import { getDemoDirectory } from "@/server/demo/queries";
import { DemoRoles } from "./demo-roles";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations("auth.login");
  const tTest = await getTranslations("auth.testLogin");
  const { error } = await searchParams;
  // Acceso de prueba (ADR 0005): nunca en producción; se comprueba en servidor.
  const testLogin = testLoginConfigFromProcess() !== null;
  // Demo por rol (ADR 0012): solo con el modo prueba en la web y en la base de datos.
  const demo = await getDemoDirectory();

  return (
    <>
      <h1>{t("title")}</h1>
      {error === "enlace" ? (
        <p className="error" role="alert">
          {t("linkInvalid")}
        </p>
      ) : null}
      <p>{t("intro")}</p>
      <LoginForm />
      {demo || testLogin ? (
        // Web de prueba: un botón despliega las demás formas de entrar (ADR 0012). Con
        // <details> funciona sin JavaScript y el lector de pantalla anuncia si está abierto.
        <details className="test-access">
          <summary className="button-secondary">{tTest("toggle")}</summary>
          {demo ? <DemoRoles directory={demo} /> : null}
          {testLogin ? (
            <section aria-labelledby="test-login-title" className="stack test-login">
              <h2 id="test-login-title">{tTest("title")}</h2>
              <p className="hint">{tTest("hint")}</p>
              <form action={signInAsTestUser}>
                <button className="button-secondary" type="submit">
                  {tTest("button")}
                </button>
              </form>
            </section>
          ) : null}
        </details>
      ) : null}
    </>
  );
}
