-- Iteración 1: alta del salón (RF-02) con su propietario (RF-04).
-- Requisitos: RF-02, RF-04, RNF-10, RNF-11.

-- ---------------------------------------------------------------------------
-- Reglas que faltaban en salons
-- ---------------------------------------------------------------------------
-- Mismos idiomas que packages/i18n (LOCALES). Si se añade uno, nueva migración.
alter table public.salons
  add constraint salons_default_locale_known
    check (default_locale in ('es', 'ca', 'en', 'de', 'ar')),
  add constraint salons_address_length
    check (address is null or char_length(address) between 1 and 200);

-- ---------------------------------------------------------------------------
-- Máximo de salones por propietario
-- ---------------------------------------------------------------------------
-- Evita que una sola cuenta acapare slugs o llene la base de datos.
-- Un negocio de 1-5 personas rara vez tiene más de un local.
create function app.max_owned_salons()
returns integer
language sql
immutable
set search_path = ''
as $$ select 5 $$;

revoke all on function app.max_owned_salons() from public;

-- ---------------------------------------------------------------------------
-- public.create_salon: crea el salón y la membership owner en una transacción
-- ---------------------------------------------------------------------------
-- security definer: salons no tiene política de insert (nadie inserta directamente)
-- y memberships solo admite insert de un owner existente. Esta función es la
-- única puerta de alta y siempre deja a quien llama como owner.
-- search_path = '' y nombres totalmente cualificados (CLAUDE.md, seguridad).
create function public.create_salon(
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
  v_salon uuid;
begin
  if v_user is null then
    raise exception 'auth required' using errcode = '42501';
  end if;

  -- La zona horaria debe existir en la base de datos de zonas de Postgres (IANA).
  if not exists (
    select 1 from pg_catalog.pg_timezone_names tz where tz.name = p_time_zone
  ) then
    raise exception 'invalid time zone' using errcode = '22023';
  end if;

  -- Serializa las altas del mismo usuario para que el límite no se salte en paralelo.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));

  if (
    select count(*) from public.memberships m
    where m.user_id = v_user and m.role = 'owner'
  ) >= app.max_owned_salons() then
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

comment on function public.create_salon(text, text, text, text, text, text) is
  'Alta de salón: crea el salón y deja a quien llama como owner (RF-02, RF-04).';

revoke all on function public.create_salon(text, text, text, text, text, text) from public;
revoke all on function public.create_salon(text, text, text, text, text, text) from anon;
grant execute on function public.create_salon(text, text, text, text, text, text) to authenticated;
