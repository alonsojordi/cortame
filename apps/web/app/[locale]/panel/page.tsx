import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { signOut } from "@/server/auth/actions";
import { MFA_PATHS, ownerMfaRequirement } from "@/server/auth/mfa";
import { createSupabaseServerClient } from "@/server/supabase/server";

export default async function PanelPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { creado } = await searchParams;
  const supabase = await createSupabaseServerClient();
  // getClaims verifica la firma del JWT en servidor; no confiar en getSession aquí.
  const { data } = await supabase.auth.getClaims();
  const locale = await getLocale();
  const email = typeof data?.claims.email === "string" ? data.claims.email : null;
  if (!data?.claims || !email) {
    redirect({ href: "/entrar", locale });
    return null;
  }

  // RNF-01: un propietario no entra al panel sin la verificación en dos pasos.
  const mfa = await ownerMfaRequirement(supabase, data.claims.sub);
  if (mfa !== "none") {
    redirect({ href: MFA_PATHS[mfa], locale });
    return null;
  }

  const t = await getTranslations("panel");
  const tSalon = await getTranslations("salon");
  // RLS: solo devuelve los salones en los que la persona tiene membership.
  const { data: salons } = await supabase.from("salons").select("id, name").order("name");

  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("greeting", { email })}</p>
      {creado === "1" ? (
        <p className="notice" role="status">
          {tSalon("created")}
        </p>
      ) : null}
      {salons && salons.length > 0 ? (
        <ul>
          {salons.map((salon) => (
            <li key={salon.id}>{salon.name}</li>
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
      <form action={signOut}>
        <button className="button-secondary" type="submit">
          {t("signOut")}
        </button>
      </form>
    </>
  );
}
