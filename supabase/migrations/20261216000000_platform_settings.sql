-- Ajustes de la plataforma que cambia el administrador desde /admin (ADR 0030).
-- Requisitos: RNF-01, RNF-41. Sustituye a variables de Vercel que no son secretos.
--
-- - app.platform_settings: una sola fila. Está en el esquema app (la API no lo publica) y
--   anon y authenticated no tienen ningún permiso sobre la tabla.
-- - public.get_platform_settings(): lectura pública de ajustes que no son secretos
--   (la web lo lee para pintar el texto de "Tus datos").
-- - public.set_platform_settings(...): solo la ejecuta service_role. El administrador se
--   comprueba en el servidor (ADR 0006: PLATFORM_ADMIN_EMAILS + MFA), porque la base de
--   datos no conoce quién es administrador. (El registro de auditoría de plataforma sigue pendiente, ADR 0006.)

create table app.platform_settings (
  id boolean primary key default true,
  whatsapp_reminders boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint platform_settings_single_row check (id)
);

comment on table app.platform_settings is
  'Una fila con los ajustes de la plataforma que no son secretos. Solo la cambia service_role desde /admin (ADR 0030).';

insert into app.platform_settings (id) values (true);

alter table app.platform_settings enable row level security;
-- Sin políticas: nadie con anon o authenticated la lee ni la escribe directamente.
revoke all on table app.platform_settings from public, anon, authenticated;

create function public.get_platform_settings()
returns table (whatsapp_reminders boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.whatsapp_reminders from app.platform_settings s where s.id;
$$;

revoke all on function public.get_platform_settings() from public;
grant execute on function public.get_platform_settings() to anon, authenticated, service_role;

comment on function public.get_platform_settings() is
  'Ajustes públicos de la plataforma (no secretos). Si falta la fila, no devuelve nada y la web usa su valor por defecto.';

create function public.set_platform_settings(p_whatsapp_reminders boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_whatsapp_reminders is null then
    raise exception 'whatsapp_reminders no puede ser nulo' using errcode = '22004';
  end if;
  update app.platform_settings
     set whatsapp_reminders = p_whatsapp_reminders, updated_at = now()
   where id;
end;
$$;

revoke all on function public.set_platform_settings(boolean) from public, anon, authenticated;
grant execute on function public.set_platform_settings(boolean) to service_role;

comment on function public.set_platform_settings(boolean) is
  'Cambia los ajustes de la plataforma. Solo service_role, tras comprobar al administrador en el servidor (ADR 0030).';
