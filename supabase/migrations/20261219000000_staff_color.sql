-- Color de cada profesional en la agenda (RF-20, RF-11, docs/05-diseno.md §9.5).
-- Es el número (0 a 5) de la paleta de packages/tokens. null = se asigna solo, por orden
-- en el equipo. El color nunca es el único indicador: la agenda siempre muestra el nombre.
alter table public.staff
  add column color smallint
    constraint staff_color_range check (color between 0 and 5);

comment on column public.staff.color is
  'Color en la agenda: índice (0-5) de la paleta de tokens. null = automático.';

-- security invoker: se aplican las políticas RLS de quien llama (owner con MFA).
create function public.save_staff_color(
  p_salon_id uuid,
  p_staff_id uuid,
  p_color smallint
)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  -- Sin esto, la RLS haría que no cambiase nada en silencio.
  if not (app.has_role(p_salon_id, array['owner']::public.membership_role[]) and app.owner_mfa_ok()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  update public.staff
  set color = p_color
  where id = p_staff_id and salon_id = p_salon_id;
  if not found then
    raise exception 'staff not found' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.save_staff_color(uuid, uuid, smallint) is
  'Cambia el color de un profesional en la agenda (null = automático). Aplica la RLS de quien llama.';

revoke all on function public.save_staff_color(uuid, uuid, smallint) from public;
revoke all on function public.save_staff_color(uuid, uuid, smallint) from anon;
grant execute on function public.save_staff_color(uuid, uuid, smallint) to authenticated;
