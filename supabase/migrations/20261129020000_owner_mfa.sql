-- Iteración 1: MFA TOTP obligatoria para el rol propietario (RNF-01, ADR 0002).
-- La web obliga a activar y verificar la MFA antes de entrar al panel; la base de
-- datos lo garantiza también: las escrituras de un propietario exigen sesión aal2.
-- Supabase recomienda comprobar el claim `aal` del JWT en las políticas:
-- https://supabase.com/docs/guides/auth/auth-mfa#enforce-rules-for-mfa-logins

-- ¿La sesión actual ha pasado el segundo factor?
create function app.is_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;

revoke all on function app.is_aal2() from public;
grant execute on function app.is_aal2() to authenticated;

-- salons: solo un propietario con aal2 edita el salón.
drop policy salons_update_owner on public.salons;
create policy salons_update_owner on public.salons
  for update to authenticated
  using (app.has_role(id, array['owner']::public.membership_role[]) and app.is_aal2())
  with check (app.has_role(id, array['owner']::public.membership_role[]) and app.is_aal2());

-- memberships: gestionar el equipo también exige aal2.
drop policy memberships_insert_owner on public.memberships;
create policy memberships_insert_owner on public.memberships
  for insert to authenticated
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2());

drop policy memberships_update_owner on public.memberships;
create policy memberships_update_owner on public.memberships
  for update to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2())
  with check (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2());

drop policy memberships_delete_owner on public.memberships;
create policy memberships_delete_owner on public.memberships
  for delete to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.is_aal2());

comment on function app.is_aal2() is
  'true si la sesión ha verificado el segundo factor (claim aal = aal2). Lo exigen las escrituras de propietario (RNF-01).';

-- create_salon: quien ya es propietario necesita aal2 para dar de alta otro salón.
-- La primera alta se permite con aal1: justo después, la web obliga a activar la MFA.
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

  if v_owned > 0 and not app.is_aal2() then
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
