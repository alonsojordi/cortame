import { getTranslations } from "next-intl/server";
import { signOut } from "@/server/auth/actions";
import { getAccountMenu } from "@/server/auth/account";
import { NavLink } from "./nav-link";

/** Menú de la cuenta en la cabecera, solo con sesión: tus salones, administración y salir. */
export async function AccountBar() {
  const account = await getAccountMenu();
  if (!account) return null;
  const [t, tPanel, tAdmin, tNotifications] = await Promise.all([
    getTranslations("nav"),
    getTranslations("panel"),
    getTranslations("admin"),
    getTranslations("notifications"),
  ]);

  return (
    <>
      <nav className="account-nav" aria-label={t("account")}>
        <ul>
          <li>
            <NavLink href="/panel" exact>
              {t("mySalons")}
            </NavLink>
          </li>
          <li>
            <NavLink href="/panel/avisos">{tNotifications("link")}</NavLink>
          </li>
          {account.isAdmin ? (
            <li>
              <NavLink href="/admin">{tAdmin("link")}</NavLink>
            </li>
          ) : null}
        </ul>
      </nav>
      <form className="sign-out" action={signOut}>
        <button className="button-quiet" type="submit">
          {tPanel("signOut")}
        </button>
      </form>
    </>
  );
}
