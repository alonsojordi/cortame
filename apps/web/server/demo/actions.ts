"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "../supabase/admin";
import { setRememberCookie } from "../auth/remember";
import { createSupabaseServerClient } from "../supabase/server";
import { DEMO_ROLES } from "./config";
import { getDemoDirectory } from "./queries";

const roleSchema = z.enum(DEMO_ROLES);

/**
 * Entrar sin correo con una cuenta demo compartida (ADR 0012): gestor o administrador. Todo
 * se vuelve a comprobar aquí, en el servidor: modo prueba en la web y en la base de datos, y
 * que la cuenta sea la que anuncia la demo. Nunca entra en una cuenta que no sea demo.
 */
export async function signInAsDemo(formData: FormData): Promise<never> {
  const locale = await getLocale();
  const prefix = locale === "es" ? "" : `/${locale}`;
  const login = `${prefix}/entrar`;

  const role = roleSchema.safeParse(formData.get("role"));
  if (!role.success) redirect(login);
  const directory = await getDemoDirectory();
  const admin = createSupabaseAdminClient();
  if (!directory || !admin) redirect(login);

  const email = role.data === "admin" ? directory.admin_email : directory.manager_email;
  const ok = await signInWithLink(admin, email);
  if (!ok) redirect(`${login}?error=enlace`);
  redirect(role.data === "admin" ? `${prefix}/admin` : `${prefix}/panel`);
}

/**
 * Genera un enlace de acceso y lo verifica en el servidor, sin enviar correo. La cuenta ya
 * existe (la crea app.demo_reset): demo_directory solo responde si las dos existen.
 * La cuenta es compartida: si dos personas entran a la vez, el enlace de una invalida el de
 * la otra (Supabase guarda un solo enlace por cuenta), así que se reintenta.
 */
async function signInWithLink(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  email: string,
): Promise<boolean> {
  // La demo nunca hereda un «Recordarme» anterior (ADR 0018).
  await setRememberCookie(null);
  const supabase = await createSupabaseServerClient({ remember: false });
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !data.properties.hashed_token) continue;
    const { error: verifyError } = await supabase.auth.verifyOtp({
      token_hash: data.properties.hashed_token,
      type: "email",
    });
    if (!verifyError) return true;
    await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
  }
  return false;
}
