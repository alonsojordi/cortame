-- Buscador de salones para clientes (ADR 0013, RF-3D).
-- - Cada salón decide si aparece: salons.listed, apagado por defecto.
-- - La búsqueda solo devuelve nombre, dirección y enlace de reserva de los salones que lo han
--   activado (y, en modo prueba, los de la demo). Nada de profesionales, teléfonos ni clientes.
-- - Solo la llama el servidor de la web (service_role). anon y authenticated no pueden.

alter table public.salons
  add column listed boolean not null default false;

comment on column public.salons.listed is
  'true si el salón ha elegido aparecer en el buscador público de Cortame (ADR 0013). Por defecto, false.';

-- ---------------------------------------------------------------------------
-- Texto para comparar: minúsculas y sin tildes, para que "peluqueria" encuentre
-- "Peluquería" y "lleida" encuentre "Lleida". Sin extensiones: translate() con las letras
-- del castellano y el catalán.
-- ---------------------------------------------------------------------------
create function app.search_fold(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.translate(
    pg_catalog.lower(coalesce(p_text, '')),
    'áàâäãéèêëíìîïóòôöõúùûüñç',
    'aaaaaeeeeiiiiooooouuuunc'
  );
$$;

revoke all on function app.search_fold(text) from public;

comment on function app.search_fold(text) is
  'Minúsculas y sin tildes, para comparar en el buscador de salones (ADR 0013).';

-- ---------------------------------------------------------------------------
-- Búsqueda
-- ---------------------------------------------------------------------------
-- strpos en lugar de like: lo que escribe el cliente no se interpreta como patrón (% o _).
-- Con menos de 2 letras no devuelve nada: así no se puede listar el directorio entero de golpe.
-- Los salones de la demo solo salen si la web y la base de datos están en modo prueba
-- (ADR 0010): la web lo indica con p_include_demo.
create function public.search_salons(p_query text, p_include_demo boolean default false)
returns table (slug text, name text, address text)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select app.search_fold(pg_catalog.btrim(coalesce(p_query, ''))) as term
  )
  select s.slug, s.name, s.address
  from public.salons s, q
  where pg_catalog.char_length(q.term) between 2 and 60
    and (s.listed or (p_include_demo and app.test_mode() and app.is_demo_salon(s.id)))
    and (
      pg_catalog.strpos(app.search_fold(s.name), q.term) > 0
      or pg_catalog.strpos(app.search_fold(s.address), q.term) > 0
    )
  order by s.name, s.slug
  limit 20;
$$;

revoke all on function public.search_salons(text, boolean) from public, anon, authenticated;
grant execute on function public.search_salons(text, boolean) to service_role;

comment on function public.search_salons(text, boolean) is
  'Salones que han elegido salir en el buscador (y los de la demo si la web y la base de datos están en modo prueba) cuyo nombre o dirección contienen el texto. Máximo 20 (ADR 0013).';
