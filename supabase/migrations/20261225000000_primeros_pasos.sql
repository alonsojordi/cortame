-- Primeros pasos del salón (RF-47, ADR 0050).
-- Qué pasos ha dado ya el salón y si el propietario cerró la lista. Se guarda en el salón
-- (no en el navegador) para que la lista no reaparezca en otro móvil u ordenador.
alter table public.salons
  add column setup_hours_at timestamptz,
  add column setup_solo_at timestamptz,
  add column setup_shared_at timestamptz,
  add column setup_dismissed_at timestamptz;

comment on column public.salons.setup_hours_at is 'Primeros pasos: el propietario guardó el horario.';
comment on column public.salons.setup_solo_at is 'Primeros pasos: el propietario marcó «trabajo solo».';
comment on column public.salons.setup_shared_at is 'Primeros pasos: se copió el enlace o se descargó el cartel o el QR.';
comment on column public.salons.setup_dismissed_at is 'Primeros pasos: el propietario cerró la lista.';

-- Los salones que ya tienen servicios y equipo no vuelven a ver la lista.
update public.salons s
set setup_dismissed_at = pg_catalog.now()
where exists (select 1 from public.services v where v.salon_id = s.id)
  and exists (select 1 from public.staff t where t.salon_id = s.id);

-- security invoker: se aplica la RLS de salons (solo el propietario con MFA actualiza).
-- Si lo llama otra persona, no cambia ninguna fila.
create function public.mark_setup_step(p_salon_id uuid, p_step text)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if p_step not in ('hours', 'solo', 'shared', 'dismiss') then
    raise exception 'invalid step' using errcode = '22023';
  end if;
  update public.salons
  set
    setup_hours_at = case when p_step = 'hours' then coalesce(setup_hours_at, pg_catalog.now()) else setup_hours_at end,
    setup_solo_at = case when p_step = 'solo' then coalesce(setup_solo_at, pg_catalog.now()) else setup_solo_at end,
    setup_shared_at = case when p_step = 'shared' then coalesce(setup_shared_at, pg_catalog.now()) else setup_shared_at end,
    setup_dismissed_at = case when p_step = 'dismiss' then coalesce(setup_dismissed_at, pg_catalog.now()) else setup_dismissed_at end
  where id = p_salon_id;
end;
$$;

comment on function public.mark_setup_step(uuid, text) is
  'Marca un paso de los primeros pasos del salón (RF-47). Solo cambia algo si quien llama es propietario con MFA.';

revoke all on function public.mark_setup_step(uuid, text) from public, anon;
grant execute on function public.mark_setup_step(uuid, text) to authenticated;
