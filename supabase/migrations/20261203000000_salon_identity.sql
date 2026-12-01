-- Identidad pública del salón, imágenes y origen de las visitas (ADR 0020; RF-30, RF-3A, RF-3C).
-- - salons: usuario de Instagram, política de cancelación y las rutas de logotipo y portada
--   (con su texto alternativo, obligatorio).
-- - Bucket privado `salon-media`: solo un owner con MFA escribe en la carpeta de su salón. Las
--   imágenes se sirven desde la web (misma dirección, sin recursos de terceros en el navegador).
-- - salon_visits: contador diario de visitas por origen. Sin cookies, sin IP, sin datos personales.

-- ---------------------------------------------------------------------------
-- salons
-- ---------------------------------------------------------------------------
alter table public.salons
  add column instagram text
    constraint salons_instagram_format check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  add column cancellation_policy text
    constraint salons_cancellation_policy_length check (
      cancellation_policy is null or char_length(cancellation_policy) between 1 and 500
    ),
  add column logo_path text,
  add column logo_alt text,
  add column cover_path text,
  add column cover_alt text,
  -- La imagen siempre vive en la carpeta de su salón y siempre lleva texto alternativo.
  add constraint salons_logo_path_check check (
    logo_path is null or logo_path ~ ('^' || id::text || '/logo-[0-9a-f]{16}\.webp$')
  ),
  add constraint salons_cover_path_check check (
    cover_path is null or cover_path ~ ('^' || id::text || '/cover-[0-9a-f]{16}\.webp$')
  ),
  add constraint salons_logo_alt_check check (
    (logo_path is null and logo_alt is null)
    or (logo_path is not null and logo_alt is not null and char_length(logo_alt) between 3 and 160)
  ),
  add constraint salons_cover_alt_check check (
    (cover_path is null and cover_alt is null)
    or (cover_path is not null and cover_alt is not null and char_length(cover_alt) between 3 and 160)
  );

comment on column public.salons.cancellation_policy is
  'Texto libre de la política de cancelación, visible antes de reservar (RF-3C). Opcional.';

-- ---------------------------------------------------------------------------
-- Bucket de imágenes
-- ---------------------------------------------------------------------------
-- Privado: nadie lo lee por la API pública de Storage. La web lo sirve con la clave secreta.
-- Solo webp y 2 MB: la web recomprime todo (y quita los metadatos EXIF) antes de subir.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('salon-media', 'salon-media', false, 2097152, array['image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 2097152, allowed_mime_types = array['image/webp'];

-- Salón al que pertenece un objeto del bucket: la primera carpeta de su ruta. null si no es un uuid.
create function app.media_salon(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when (pg_catalog.string_to_array(p_name, '/'))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then ((pg_catalog.string_to_array(p_name, '/'))[1])::uuid
  end;
$$;

revoke all on function app.media_salon(text) from public, anon;
grant execute on function app.media_salon(text) to authenticated;

-- Los miembros del salón ven sus imágenes; solo el owner con MFA las sube, cambia o borra.
create policy salon_media_select on storage.objects
  for select to authenticated
  using (bucket_id = 'salon-media' and app.has_role(app.media_salon(name)));

create policy salon_media_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'salon-media'
    and app.has_role(app.media_salon(name), array['owner']::public.membership_role[])
    and app.owner_mfa_ok()
  );

create policy salon_media_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'salon-media'
    and app.has_role(app.media_salon(name), array['owner']::public.membership_role[])
    and app.owner_mfa_ok()
  )
  with check (
    bucket_id = 'salon-media'
    and app.has_role(app.media_salon(name), array['owner']::public.membership_role[])
    and app.owner_mfa_ok()
  );

create policy salon_media_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'salon-media'
    and app.has_role(app.media_salon(name), array['owner']::public.membership_role[])
    and app.owner_mfa_ok()
  );

-- ---------------------------------------------------------------------------
-- Visitas por origen
-- ---------------------------------------------------------------------------
create table public.salon_visits (
  salon_id uuid not null references public.salons (id) on delete cascade,
  -- Día en la zona del salón.
  day date not null,
  origin text not null
    constraint salon_visits_origin_check check (
      origin in ('direct', 'instagram', 'google', 'poster', 'whatsapp', 'facebook', 'other')
    ),
  visits integer not null default 1 check (visits > 0),
  primary key (salon_id, day, origin)
);

comment on table public.salon_visits is
  'Visitas diarias a la página del salón por origen (RF-3A). Solo contadores: sin cookies, IP ni datos personales.';

alter table public.salon_visits enable row level security;
revoke all on table public.salon_visits from anon, authenticated;
grant select on table public.salon_visits to authenticated;

-- El owner ve los contadores de su salón. Nadie escribe por la API: solo la función de abajo.
create policy salon_visits_select_owner on public.salon_visits
  for select to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]));

create function public.record_salon_visit(p_salon_id uuid, p_origin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
begin
  select s.time_zone into v_tz from public.salons s where s.id = p_salon_id;
  if v_tz is null then
    return;
  end if;
  insert into public.salon_visits as v (salon_id, day, origin)
  values (p_salon_id, (pg_catalog.now() at time zone v_tz)::date, p_origin)
  on conflict (salon_id, day, origin) do update set visits = v.visits + 1;
end;
$$;

revoke all on function public.record_salon_visit(uuid, text) from public, anon, authenticated;
grant execute on function public.record_salon_visit(uuid, text) to service_role;
grant insert, update on table public.salon_visits to service_role;
grant select on table public.salon_visits to service_role;
