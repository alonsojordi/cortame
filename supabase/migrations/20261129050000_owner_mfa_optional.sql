-- MFA de propietarios aplazable (ADR 0007, cambia RNF-01): quien aún no ha activado la
-- verificación en dos pasos puede usar su salón con el enlace mágico. En cuanto tiene un
-- factor TOTP verificado, sus escrituras vuelven a exigir aal2.
-- Es el patrón de Supabase para exigir MFA solo a quien la ha activado:
-- https://supabase.com/docs/guides/auth/auth-mfa#enforce-rules-for-mfa-logins

-- Las políticas guardan la función por su OID: al renombrarla, siguen usándola.
alter function app.is_aal2() rename to owner_mfa_ok;

-- security definer porque lee auth.mfa_factors, que el rol authenticated no ve.
-- Solo consulta los factores de la propia sesión (auth.uid()).
create or replace function app.owner_mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    or not exists (
      select 1
      from auth.mfa_factors f
      where f.user_id = (select auth.uid())
        and f.status = 'verified'
    );
$$;

revoke all on function app.owner_mfa_ok() from public;
grant execute on function app.owner_mfa_ok() to authenticated;

comment on function app.owner_mfa_ok() is
  'true si la sesión ha pasado el segundo factor (aal2) o si la persona aún no ha activado ninguno. Lo exigen las escrituras de propietario (RNF-01, ADR 0007).';

-- create_salon llamaba a la función por su nombre: se vuelve a crear con el nuevo.
create or replace function public.create_salon(
  p_name text,
  p_slug text,
  p_time_zone text default 'Europe/Madrid',
  p_default_locale text default 'es',
  p_phone text default null,
  p_address text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owned integer;
  v_salon uuid;
begin
  if v_user is null then
    raise exception 'auth required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from pg_catalog.pg_timezone_names tz where tz.name = p_time_zone
  ) then
    raise exception 'invalid time zone' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));

  select count(*) into v_owned
  from public.memberships m
  where m.user_id = v_user and m.role = 'owner';

  if v_owned > 0 and not app.owner_mfa_ok() then
    raise exception 'mfa required' using errcode = '42501', hint = 'mfa_required';
  end if;

  if v_owned >= app.max_owned_salons() then
    raise exception 'owned salon limit reached' using errcode = 'P0001', hint = 'salon_limit';
  end if;

  insert into public.salons (name, slug, time_zone, default_locale, phone, address)
  values (p_name, p_slug, p_time_zone, p_default_locale, p_phone, p_address)
  returning id into v_salon;

  insert into public.memberships (salon_id, user_id, role)
  values (v_salon, v_user, 'owner');

  return v_salon;
end;
$$;
