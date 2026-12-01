-- Registro de auditoría del salón (RF-64, RNF-40; ADR 0023): quién hizo qué y cuándo, visible
-- para el propietario y que nadie puede cambiar ni borrar.
-- - Sin datos personales: solo el salón, la persona que actuó (su id de cuenta), la acción y la hora.
--   Nunca el nombre ni el teléfono de un cliente. Al mostrarlo, la web pone el nombre del
--   profesional o el rol de la cuenta.
-- - Inmutable: nadie escribe con insert/update/delete desde la API, y un disparador impide
--   cambiar o borrar una fila (solo se borran en bloque al borrar el salón entero).
-- - Se escribe desde disparadores (equipo y fichas de cliente) y desde record_audit() (la
--   exportación y, más adelante, la importación y la baja).

create table public.audit_log (
  id bigint generated always as identity primary key,
  salon_id uuid not null references public.salons (id) on delete cascade,
  -- Cuenta que actuó. null: una tarea automática (por ejemplo, la limpieza de clientes
  -- inactivos). Sin clave foránea: el registro conserva el id aunque la cuenta se borre.
  actor_id uuid,
  action text not null,
  created_at timestamptz not null default now(),
  constraint audit_log_action_check check (
    action in (
      'export',
      'client_exported',
      'client_erased',
      'client_merged',
      'client_purged',
      'team_added',
      'team_removed',
      'team_role_changed',
      'staff_added',
      'staff_removed'
    )
  )
);

comment on table public.audit_log is
  'Registro de auditoría inmutable de acciones sensibles del salón (RF-64). Sin datos personales.';

create index audit_log_salon_created_idx on public.audit_log (salon_id, created_at desc, id desc);

alter table public.audit_log enable row level security;
revoke all on table public.audit_log from anon, authenticated;
grant select on table public.audit_log to authenticated;

-- Solo el propietario, con el segundo factor si lo tiene (como el resto de datos sensibles).
create policy audit_log_select_owner on public.audit_log
  for select to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok());

-- Inmutable: ni un cambio ni un borrado, salvo el borrado en cascada de todo el salón.
create function app.audit_log_immutable()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.salons s where s.id = old.salon_id) then
      return old;
    end if;
  end if;
  raise exception 'audit log is immutable' using errcode = '42501';
end;
$$;

revoke all on function app.audit_log_immutable() from public, anon, authenticated;

create trigger audit_log_immutable
  before update or delete on public.audit_log
  for each row execute function app.audit_log_immutable();

create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function app.audit_log_immutable();

-- ---------------------------------------------------------------------------
-- Apuntar una acción. Es la única puerta de escritura, y solo para disparadores y funciones.
-- No apunta nada si el salón ya no existe (borrado en cascada) ni en los salones de demostración,
-- que se rehacen cada día.
-- ---------------------------------------------------------------------------
create function app.audit(p_salon_id uuid, p_action text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if app.is_demo_salon(p_salon_id) then
    return;
  end if;
  insert into public.audit_log (salon_id, actor_id, action)
  select s.id, (select auth.uid()), p_action
  from public.salons s
  where s.id = p_salon_id;
end;
$$;

revoke all on function app.audit(uuid, text) from public, anon, authenticated;

-- Acciones que la web apunta tras comprobar permisos en servidor.
create function public.record_audit(p_salon_id uuid, p_action text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_action not in ('export', 'client_exported') then
    raise exception 'action not allowed' using errcode = '22023';
  end if;
  -- La exportación completa es del propietario; exportar los datos de un cliente, también de
  -- recepción (igual que editar fichas).
  if p_action = 'export' then
    if not (
      app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()
    ) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  elsif not app.can_manage_clients(p_salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform app.audit(p_salon_id, p_action);
end;
$$;

revoke all on function public.record_audit(uuid, text) from public, anon;
grant execute on function public.record_audit(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Disparadores: equipo y fichas de cliente
-- ---------------------------------------------------------------------------
-- Cuentas que entran, cambian de rol o salen del salón. Solo se salta la primera cuenta de un
-- salón (el propietario que lo crea): añadir o quitar a otro propietario sí queda apuntado.
create function app.audit_memberships()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.role <> 'owner' or exists (
      select 1 from public.memberships m
      where m.salon_id = new.salon_id and m.id <> new.id
    ) then
      perform app.audit(new.salon_id, 'team_added');
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    perform app.audit(new.salon_id, 'team_role_changed');
    return new;
  end if;
  perform app.audit(old.salon_id, 'team_removed');
  return old;
end;
$$;

-- Profesionales (con o sin cuenta) que se añaden o se quitan.
create function app.audit_staff()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform app.audit(new.salon_id, 'staff_added');
    return new;
  end if;
  perform app.audit(old.salon_id, 'staff_removed');
  return old;
end;
$$;

-- Fichas: suprimir datos (anonimizar), unir (borra la duplicada) y la limpieza automática de
-- clientes inactivos (sin persona detrás: actor null).
create function app.audit_clients()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.anonymized_at is null and new.anonymized_at is not null then
      perform app.audit(new.salon_id, 'client_erased');
    end if;
    return new;
  end if;
  perform app.audit(
    old.salon_id,
    case when (select auth.uid()) is null then 'client_purged' else 'client_merged' end
  );
  return old;
end;
$$;

revoke all on function app.audit_memberships() from public, anon, authenticated;
revoke all on function app.audit_staff() from public, anon, authenticated;
revoke all on function app.audit_clients() from public, anon, authenticated;

create trigger memberships_audit
  after insert or delete on public.memberships
  for each row execute function app.audit_memberships();

create trigger memberships_audit_role
  after update of role on public.memberships
  for each row when (old.role is distinct from new.role)
  execute function app.audit_memberships();

create trigger staff_audit
  after insert or delete on public.staff
  for each row execute function app.audit_staff();

create trigger clients_audit_update
  after update of anonymized_at on public.clients
  for each row execute function app.audit_clients();

create trigger clients_audit_delete
  after delete on public.clients
  for each row execute function app.audit_clients();
