-- Registro de actividad más completo y baja inmediata comprobada en la base de datos
-- (RF-64, RF-65; ADR 0059).
-- 1) El registro apunta ahora los servicios que se añaden o se quitan y los cambios del horario.
-- 2) «Borrar ya» deja de apoyarse en la lectura con RLS: una función comprueba de forma explícita
--    que quien llama es propietario, con segundo factor, y que la espera ha terminado.

-- ---------------------------------------------------------------------------
-- Acciones nuevas del registro
-- ---------------------------------------------------------------------------
alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (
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
    'staff_removed',
    'import',
    'import_undone',
    'deletion_requested',
    'deletion_cancelled',
    'service_added',
    'service_removed',
    'hours_changed'
  )
);

-- ---------------------------------------------------------------------------
-- Servicios que se añaden o se quitan. «Quitar» incluye archivar (active pasa a false), que es lo
-- que hace delete_service con los servicios que ya tienen citas. No se apunta lo que ocurre en la
-- misma transacción que crea el salón; los servicios de plantilla del alta se guardan uno a uno,
-- cada uno en su transacción, y sí quedan apuntados (docs/06).
-- ---------------------------------------------------------------------------
create function app.audit_services()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.salons s where s.id = new.salon_id and s.created_at = pg_catalog.now()
    ) then
      perform app.audit(new.salon_id, 'service_added');
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    perform app.audit(new.salon_id, 'service_removed');
    return new;
  end if;
  perform app.audit(old.salon_id, 'service_removed');
  return old;
end;
$$;

revoke all on function app.audit_services() from public, anon, authenticated;

create trigger services_audit
  after insert or delete on public.services
  for each row execute function app.audit_services();

create trigger services_audit_archived
  after update of active on public.services
  for each row when (old.active and not new.active)
  execute function app.audit_services();

-- ---------------------------------------------------------------------------
-- Horario del salón: guardar el horario borra e inserta varias filas, pero se apunta una sola
-- vez por transacción. Los tramos de cada profesional (staff_id no nulo) no cuentan aquí.
-- ---------------------------------------------------------------------------
create function app.audit_salon_hours()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_salon uuid := case when tg_op = 'DELETE' then old.salon_id else new.salon_id end;
begin
  if exists (
    select 1 from public.salons s where s.id = v_salon and s.created_at = pg_catalog.now()
  ) or exists (
    select 1 from public.audit_log l
    where l.salon_id = v_salon and l.action = 'hours_changed' and l.created_at = pg_catalog.now()
  ) then
    return null;
  end if;
  perform app.audit(v_salon, 'hours_changed');
  return null;
end;
$$;

revoke all on function app.audit_salon_hours() from public, anon, authenticated;

create trigger working_hours_audit_insert
  after insert on public.working_hours
  for each row when (new.staff_id is null)
  execute function app.audit_salon_hours();

create trigger working_hours_audit_delete
  after delete on public.working_hours
  for each row when (old.staff_id is null)
  execute function app.audit_salon_hours();

-- ---------------------------------------------------------------------------
-- Baja inmediata: comprobación explícita del propietario
-- ---------------------------------------------------------------------------
-- Devuelve true si la baja pedida ya ha vencido y quien llama es propietario del salón con
-- segundo factor. Cualquier otra persona recibe 42501; si no hay baja pedida, P0002.
create function public.owner_deletion_due(p_salon_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()
  ) or app.is_demo_salon(p_salon_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.salon_deletions d where d.salon_id = p_salon_id) then
    raise exception 'no pending deletion' using errcode = 'P0002';
  end if;
  return exists (
    select 1 from public.salon_deletions d
    where d.salon_id = p_salon_id and d.scheduled_at <= pg_catalog.now()
  );
end;
$$;

comment on function public.owner_deletion_due(uuid) is
  'Comprueba que quien llama es propietario con MFA y si la baja pedida ya venció (RF-65).';

revoke all on function public.owner_deletion_due(uuid) from public, anon;
grant execute on function public.owner_deletion_due(uuid) to authenticated;

create trigger working_hours_audit_update
  after update on public.working_hours
  for each row when (old.staff_id is null or new.staff_id is null)
  execute function app.audit_salon_hours();
