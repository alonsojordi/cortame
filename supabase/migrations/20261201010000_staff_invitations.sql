-- Invitar al equipo por email y quitar el acceso al momento (RF-06, ADR 0016).
-- - El dueño invita a un profesional con su email. La invitación caduca a los 7 días.
-- - Quien entra en Cortame con ese email (ya verificado por Supabase Auth) la ve en su panel
--   y la acepta: pasa a tener rol staff en el salón y queda enlazado a su ficha (staff.user_id).
--   No hace falta token: el email verificado de la sesión es la prueba.
-- - El dueño quita el acceso al momento: se borra la membership y se desenlaza la ficha.
-- Requisitos: RF-04, RF-06, RNF-01, RNF-10, RNF-11.

create table public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  staff_id uuid not null,
  -- En minúsculas, como lo normaliza emailSchema de @cortame/core.
  email text not null
    constraint staff_invitations_email_format
      check (char_length(email) between 3 and 254 and email = pg_catalog.lower(email) and email like '%_@_%'),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  -- Una invitación pendiente por profesional: invitar otra vez la sustituye.
  constraint staff_invitations_staff_key unique (staff_id),
  constraint staff_invitations_staff_fkey
    foreign key (staff_id, salon_id) references public.staff (id, salon_id) on delete cascade
);

comment on table public.staff_invitations is
  'Invitaciones pendientes para que un profesional entre con su cuenta (RF-06). Al aceptarla se borra.';

create index staff_invitations_salon_id_idx on public.staff_invitations (salon_id);
create index staff_invitations_email_idx on public.staff_invitations (email);

-- ---------------------------------------------------------------------------
-- Fechas y límite de envíos. El servidor fija las fechas (nadie crea una invitación que no
-- caduca) y cada salón puede invitar como mucho 20 veces al día: el correo sale desde
-- Cortame con textos que escribe el dueño, y así no sirve para enviar correo masivo.
-- Al crear una invitación se borran las caducadas de cualquier salón (RGPD art. 5.1.c).
-- ---------------------------------------------------------------------------
alter table public.staff_invitations
  add constraint staff_invitations_expiry check (expires_at <= created_at + interval '7 days');

create table app.staff_invitation_sends (
  salon_id uuid not null references public.salons (id) on delete cascade,
  day date not null,
  sent integer not null default 0,
  primary key (salon_id, day)
);

alter table app.staff_invitation_sends enable row level security;
revoke all on table app.staff_invitation_sends from public, anon, authenticated;

create function app.staff_invitations_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (pg_catalog.now() at time zone 'UTC')::date;
  v_sent integer;
begin
  new.created_at := pg_catalog.now();
  new.expires_at := pg_catalog.now() + interval '7 days';

  delete from public.staff_invitations i where i.expires_at <= pg_catalog.now();
  delete from app.staff_invitation_sends q where q.day < v_today;

  insert into app.staff_invitation_sends as q (salon_id, day, sent)
  values (new.salon_id, v_today, 1)
  on conflict (salon_id, day) do update set sent = q.sent + 1
  returning q.sent into v_sent;
  if v_sent > 20 then
    raise exception 'demasiadas invitaciones hoy' using errcode = 'P0001', hint = 'invite_limit';
  end if;
  return new;
end;
$$;

revoke all on function app.staff_invitations_before_insert() from public;

create trigger staff_invitations_before_insert
  before insert on public.staff_invitations
  for each row execute function app.staff_invitations_before_insert();

-- ---------------------------------------------------------------------------
-- RLS: solo el owner (con la MFA si la tiene) ve, crea y borra las de su salón.
-- La persona invitada no lee la tabla: usa public.my_staff_invitations().
-- ---------------------------------------------------------------------------
alter table public.staff_invitations enable row level security;
revoke all on table public.staff_invitations from anon;
revoke update on table public.staff_invitations from authenticated;

create policy staff_invitations_select_owner on public.staff_invitations
  for select to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok());

create policy staff_invitations_insert_owner on public.staff_invitations
  for insert to authenticated
  with check (
    app.has_role(salon_id, array['owner']::public.membership_role[])
    and app.owner_mfa_ok()
    and invited_by = (select auth.uid())
  );

create policy staff_invitations_delete_owner on public.staff_invitations
  for delete to authenticated
  using (app.has_role(salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok());

-- ---------------------------------------------------------------------------
-- Email verificado de la sesión, o null. Supabase solo emite sesión tras confirmar el
-- email, pero se comprueba igualmente en auth.users.
-- ---------------------------------------------------------------------------
create function app.my_verified_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.lower(u.email)
  from auth.users u
  where u.id = (select auth.uid())
    and u.email_confirmed_at is not null
    and u.email is not null;
$$;

revoke all on function app.my_verified_email() from public;

-- ---------------------------------------------------------------------------
-- Invitaciones pendientes para la persona con sesión
-- ---------------------------------------------------------------------------
create function public.my_staff_invitations()
returns table (id uuid, salon_name text, staff_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, s.name, st.name
  from public.staff_invitations i
  join public.salons s on s.id = i.salon_id
  join public.staff st on st.id = i.staff_id
  where i.email = app.my_verified_email()
    and i.expires_at > pg_catalog.now()
    and st.user_id is null
  order by i.created_at;
$$;

revoke all on function public.my_staff_invitations() from public, anon;
grant execute on function public.my_staff_invitations() to authenticated;

comment on function public.my_staff_invitations() is
  'Invitaciones pendientes y sin caducar para el email verificado de la sesión (RF-06).';

-- ---------------------------------------------------------------------------
-- Aceptar: rol staff en el salón y ficha enlazada, todo o nada.
-- ---------------------------------------------------------------------------
create function public.accept_staff_invitation(p_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_invitation public.staff_invitations%rowtype;
begin
  if v_user is null then
    raise exception 'sin sesión' using errcode = '42501';
  end if;

  -- Mismo orden de bloqueo que revoke_staff_access (primero la ficha, después la
  -- invitación), para que aceptar y quitar a la vez no acaben en un deadlock.
  perform 1
  from public.staff st
  join public.staff_invitations i on i.staff_id = st.id and i.salon_id = st.salon_id
  where i.id = p_invitation_id
  for update of st;

  select * into v_invitation
  from public.staff_invitations i
  where i.id = p_invitation_id
    and i.email = app.my_verified_email()
    and i.expires_at > pg_catalog.now()
  for update;
  if not found then
    -- Igual si no existe, si es de otro email o si ha caducado: no se revela nada.
    raise exception 'invitación no válida' using errcode = 'P0002', hint = 'invitation_invalid';
  end if;

  if exists (
    select 1 from public.memberships m
    where m.salon_id = v_invitation.salon_id and m.user_id = v_user
  ) then
    raise exception 'ya tiene acceso a este salón' using errcode = 'P0001', hint = 'already_member';
  end if;

  update public.staff st
  set user_id = v_user
  where st.id = v_invitation.staff_id
    and st.salon_id = v_invitation.salon_id
    and st.user_id is null;
  if not found then
    raise exception 'la ficha ya tiene cuenta' using errcode = 'P0001', hint = 'staff_taken';
  end if;

  insert into public.memberships (user_id, salon_id, role)
  values (v_user, v_invitation.salon_id, 'staff');

  delete from public.staff_invitations i where i.id = v_invitation.id;
  return v_invitation.salon_id;
end;
$$;

revoke all on function public.accept_staff_invitation(uuid) from public, anon;
grant execute on function public.accept_staff_invitation(uuid) to authenticated;

comment on function public.accept_staff_invitation(uuid) is
  'Acepta una invitación del email verificado de la sesión: rol staff y ficha enlazada (RF-06).';

-- ---------------------------------------------------------------------------
-- Quitar el acceso al momento (RF-06). Solo el owner con la MFA si la tiene. Nunca quita
-- a un owner ni a recepción: solo la membership staff de quien está enlazado a la ficha.
-- ---------------------------------------------------------------------------
create function public.revoke_staff_access(p_salon_id uuid, p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid;
  v_role public.membership_role;
begin
  if not (app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()) then
    raise exception 'sin permiso' using errcode = '42501';
  end if;

  select st.user_id into v_member
  from public.staff st
  where st.id = p_staff_id and st.salon_id = p_salon_id
  for update;
  if not found then
    raise exception 'profesional no encontrado' using errcode = 'P0002';
  end if;

  if v_member is not null then
    select m.role into v_role
    from public.memberships m
    where m.salon_id = p_salon_id and m.user_id = v_member
    for update;
    -- Solo se quita a profesionales. Si la ficha es de un owner o de recepción, no se toca nada.
    if found and v_role <> 'staff' then
      raise exception 'no es un profesional' using errcode = 'P0001', hint = 'not_staff';
    end if;
  end if;

  delete from public.staff_invitations i where i.staff_id = p_staff_id;
  if v_member is null then
    return;
  end if;

  update public.staff st set user_id = null where st.id = p_staff_id;
  delete from public.memberships m
  where m.salon_id = p_salon_id and m.user_id = v_member and m.role = 'staff';
end;
$$;

revoke all on function public.revoke_staff_access(uuid, uuid) from public, anon;
grant execute on function public.revoke_staff_access(uuid, uuid) to authenticated;

comment on function public.revoke_staff_access(uuid, uuid) is
  'El owner quita al momento el acceso de un profesional y anula su invitación (RF-06).';
