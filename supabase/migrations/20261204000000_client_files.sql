-- Fichas de cliente (RF-24, RF-25, RF-60; base de RF-2A). ADR 0021.
-- Requisitos: RF-04, RF-24, RF-25, RF-60 · RGPD art. 15, 16, 17 y 20.
--
-- - clients: notas privadas del salón y marca de ficha suprimida (anonimizada).
-- - client_notes: notas técnicas con fecha (fórmulas de color, observaciones), texto libre.
-- - Nadie escribe directamente en estas tablas: todo pasa por funciones que comprueban el rol.
--   Todos los miembros del salón leen las fichas (la agenda ya muestra su teléfono).
-- - Quién puede qué:
--     notas privadas y técnicas ........ propietario (con MFA), recepción y profesional
--     editar contacto y unir fichas .... propietario (con MFA) y recepción
--     suprimir los datos de un cliente . solo el propietario (con MFA)

-- ---------------------------------------------------------------------------
-- clients
-- ---------------------------------------------------------------------------
alter table public.clients
  add column notes text
    constraint clients_notes_length check (notes is null or char_length(notes) between 1 and 2000),
  add column anonymized_at timestamptz;

comment on column public.clients.notes is
  'Notas privadas del salón sobre el cliente (RF-24). Nunca se muestran al cliente.';
comment on column public.clients.anonymized_at is
  'Cuándo se suprimieron sus datos a petición (RF-60). La ficha y sus citas pasadas se conservan sin datos personales.';

-- ---------------------------------------------------------------------------
-- Notas técnicas con fecha
-- ---------------------------------------------------------------------------
create table public.client_notes (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null,
  client_id uuid not null,
  body text not null
    constraint client_notes_body_length check (char_length(body) between 1 and 2000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint client_notes_client_fkey
    foreign key (client_id, salon_id) references public.clients (id, salon_id) on delete cascade
);

comment on table public.client_notes is
  'Notas técnicas con fecha de cada cliente, como fórmulas de color (RF-24, base de RF-2A).';

create index client_notes_client_idx on public.client_notes (client_id, created_at desc);
create index client_notes_salon_idx on public.client_notes (salon_id);

alter table public.client_notes enable row level security;
revoke all on table public.client_notes from anon, authenticated;
grant select on table public.client_notes to authenticated;

create policy client_notes_select_members on public.client_notes
  for select to authenticated
  using (app.has_role(salon_id));

-- Para buscar por nombre sin tildes ni mayúsculas el servidor trae las fichas del salón
-- (son pocas, de 1 a 5 personas) y filtra con packages/core.

-- ---------------------------------------------------------------------------
-- Permisos por rol
-- ---------------------------------------------------------------------------
-- Escribir notas: cualquier miembro. El propietario, con el segundo factor si lo tiene.
create function app.can_edit_client_notes(p_salon_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    app.has_role(p_salon_id, array['reception', 'staff']::public.membership_role[])
    or (app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok())
$$;

-- Editar el contacto y unir fichas: recepción y propietario (con MFA).
create function app.can_manage_clients(p_salon_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    app.has_role(p_salon_id, array['reception']::public.membership_role[])
    or (app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok())
$$;

revoke all on function app.can_edit_client_notes(uuid) from public, anon;
revoke all on function app.can_manage_clients(uuid) from public, anon;
grant execute on function app.can_edit_client_notes(uuid) to authenticated;
grant execute on function app.can_manage_clients(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Notas privadas de la ficha
-- ---------------------------------------------------------------------------
-- p_notes vacío o solo espacios las borra. Errores: 42501 sin permiso; P0002 si la ficha no
-- existe; 55000 si ya está suprimida; 22023 si el texto no vale.
create function public.set_client_notes(p_client_id uuid, p_notes text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_client public.clients%rowtype;
  v_notes text := nullif(pg_catalog.btrim(coalesce(p_notes, '')), '');
begin
  select c.* into v_client from public.clients c where c.id = p_client_id for update;
  if not found then
    raise exception 'client not found' using errcode = 'P0002';
  end if;
  if not app.can_edit_client_notes(v_client.salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_client.anonymized_at is not null then
    raise exception 'client erased' using errcode = '55000';
  end if;
  if v_notes is not null and pg_catalog.char_length(v_notes) > 2000 then
    raise exception 'notes too long' using errcode = '22023';
  end if;
  update public.clients set notes = v_notes where id = v_client.id;
end;
$$;

revoke all on function public.set_client_notes(uuid, text) from public, anon;
grant execute on function public.set_client_notes(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Notas técnicas con fecha
-- ---------------------------------------------------------------------------
create function public.add_client_note(p_client_id uuid, p_body text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_client public.clients%rowtype;
  v_body text := pg_catalog.btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  select c.* into v_client from public.clients c where c.id = p_client_id for update;
  if not found then
    raise exception 'client not found' using errcode = 'P0002';
  end if;
  if not app.can_edit_client_notes(v_client.salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_client.anonymized_at is not null then
    raise exception 'client erased' using errcode = '55000';
  end if;
  if pg_catalog.char_length(v_body) not between 1 and 2000 then
    raise exception 'invalid note' using errcode = '22023';
  end if;
  insert into public.client_notes (salon_id, client_id, body, created_by)
  values (v_client.salon_id, v_client.id, v_body, (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;

-- La borra quien la escribió o quien gestiona las fichas.
create function public.delete_client_note(p_note_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_note public.client_notes%rowtype;
begin
  select n.* into v_note from public.client_notes n where n.id = p_note_id for update;
  if not found then
    raise exception 'note not found' using errcode = 'P0002';
  end if;
  if not (
    app.can_manage_clients(v_note.salon_id)
    or (v_note.created_by = (select auth.uid()) and app.can_edit_client_notes(v_note.salon_id))
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from public.client_notes where id = v_note.id;
end;
$$;

revoke all on function public.add_client_note(uuid, text) from public, anon;
revoke all on function public.delete_client_note(uuid) from public, anon;
grant execute on function public.add_client_note(uuid, text) to authenticated;
grant execute on function public.delete_client_note(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Editar el contacto (RGPD art. 16: rectificación)
-- ---------------------------------------------------------------------------
-- 23505 si otro cliente del salón ya tiene ese móvil (para juntarlos, se unen las fichas).
-- Las citas conservan los datos que se dieron al hacerlas (ADR 0019).
create function public.update_client_contact(
  p_client_id uuid,
  p_name text,
  p_phone text,
  p_email text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_client public.clients%rowtype;
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_email text := nullif(pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, ''))), '');
begin
  select c.* into v_client from public.clients c where c.id = p_client_id for update;
  if not found then
    raise exception 'client not found' using errcode = 'P0002';
  end if;
  if not app.can_manage_clients(v_client.salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_client.anonymized_at is not null then
    raise exception 'client erased' using errcode = '55000';
  end if;
  if pg_catalog.char_length(v_name) not between 1 and 80 then
    raise exception 'invalid name' using errcode = '22023';
  end if;
  -- El prefijo +999 está reservado a los móviles ficticios de las fichas suprimidas.
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{6,14}$' or p_phone like '+999%' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  if v_email is not null and (
    pg_catalog.char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ) then
    raise exception 'invalid email' using errcode = '22023';
  end if;

  update public.clients
  set name = v_name, phone = p_phone, email = v_email
  where id = v_client.id;
end;
$$;

revoke all on function public.update_client_contact(uuid, text, text, text) from public, anon;
grant execute on function public.update_client_contact(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Unir dos fichas duplicadas
-- ---------------------------------------------------------------------------
-- Las citas y las notas técnicas de p_remove pasan a p_keep, que conserva su contacto. Las
-- notas privadas de las dos se juntan. p_remove desaparece. Los datos de contacto de cada
-- cita no cambian (ADR 0019).
create function public.merge_clients(p_keep_id uuid, p_remove_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_keep public.clients%rowtype;
  v_remove public.clients%rowtype;
  v_notes text;
begin
  if p_keep_id is null or p_remove_id is null or p_keep_id = p_remove_id then
    raise exception 'two different clients' using errcode = '22023';
  end if;

  -- Se bloquean en un orden fijo para que dos uniones a la vez no se bloqueen entre sí.
  perform 1 from public.clients c
  where c.id in (p_keep_id, p_remove_id)
  order by c.id
  for update;

  select c.* into v_keep from public.clients c where c.id = p_keep_id;
  select c.* into v_remove from public.clients c where c.id = p_remove_id;
  if v_keep.id is null or v_remove.id is null or v_keep.salon_id <> v_remove.salon_id then
    raise exception 'client not found' using errcode = 'P0002';
  end if;
  if not app.can_manage_clients(v_keep.salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_keep.anonymized_at is not null or v_remove.anonymized_at is not null then
    raise exception 'client erased' using errcode = '55000';
  end if;

  v_notes := nullif(
    pg_catalog.concat_ws(E'\n\n', v_keep.notes, v_remove.notes), ''
  );

  update public.appointments set client_id = v_keep.id where client_id = v_remove.id;
  update public.client_notes set client_id = v_keep.id where client_id = v_remove.id;
  delete from public.clients where id = v_remove.id;
  update public.clients
  set notes = pg_catalog.left(v_notes, 2000),
      email = coalesce(v_keep.email, v_remove.email)
  where id = v_keep.id;
end;
$$;

revoke all on function public.merge_clients(uuid, uuid) from public, anon;
grant execute on function public.merge_clients(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Suprimir los datos de un cliente (RGPD art. 17; RF-60)
-- ---------------------------------------------------------------------------
-- No se borra la ficha para no romper la agenda ni el historial del salón: se anonimiza.
-- Nombre y notas desaparecen; el móvil pasa a un número ficticio del prefijo +999 (que no se
-- asigna a ningún país) para no chocar con el de ninguna persona real; y las citas pasadas
-- pierden el nombre y el email que se dieron al hacerlas. Solo el propietario, y solo si el
-- cliente no tiene citas por venir: primero hay que cancelarlas.
create function public.erase_client(p_client_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_client public.clients%rowtype;
begin
  select c.* into v_client from public.clients c where c.id = p_client_id for update;
  if not found then
    raise exception 'client not found' using errcode = 'P0002';
  end if;
  if not (
    app.has_role(v_client.salon_id, array['owner']::public.membership_role[])
    and app.owner_mfa_ok()
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_client.anonymized_at is not null then
    return;
  end if;
  if exists (
    select 1 from public.appointments a
    where a.client_id = v_client.id
      and a.status in ('pending', 'confirmed')
      and a.ends_at > pg_catalog.now()
  ) then
    raise exception 'client has upcoming appointments' using errcode = '55000';
  end if;

  delete from public.client_notes where client_id = v_client.id;
  update public.appointments
  set contact_name = 'Cliente suprimido', contact_email = null
  where client_id = v_client.id;
  update public.clients
  set name = 'Cliente suprimido',
      email = null,
      notes = null,
      phone = '+999' || pg_catalog.lpad(
        (((('x' || pg_catalog.substr(pg_catalog.md5(v_client.id::text), 1, 12))::bit(48))::bigint)
          % 100000000000)::text,
        11, '0'
      ),
      anonymized_at = pg_catalog.now()
  where id = v_client.id;
end;
$$;

revoke all on function public.erase_client(uuid) from public, anon;
grant execute on function public.erase_client(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Una ficha suprimida no recibe citas nuevas (carrera con una reserva que ya había resuelto
-- el cliente por su móvil). for share espera a que termine una supresión en curso.
-- ---------------------------------------------------------------------------
create function app.reject_erased_client()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.clients c
    where c.id = new.client_id and c.anonymized_at is not null
    for share
  ) then
    raise exception 'client erased' using errcode = '55000';
  end if;
  return new;
end;
$$;

revoke all on function app.reject_erased_client() from public, anon, authenticated;

create trigger appointments_reject_erased_client
  before insert or update of client_id on public.appointments
  for each row execute function app.reject_erased_client();
