-- Eliminar un servicio desde el panel (RF-10).
-- Si el servicio no tiene citas ni series, se borra del todo. Si las tiene, se desactiva
-- (active = false, online_bookable = false): deja de ofrecerse, pero el historial y los
-- informes siguen intactos. Devuelve 'deleted' o 'archived'.
-- security invoker: se aplica la RLS (solo owner con MFA verificada).

create function public.delete_service(p_salon_id uuid, p_service_id uuid)
returns text
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_used boolean;
begin
  perform 1 from public.services s where s.id = p_service_id and s.salon_id = p_salon_id;
  if not found then
    raise exception 'service not found' using errcode = 'P0002';
  end if;

  select exists (select 1 from public.appointment_items i
                  where i.service_id = p_service_id and i.salon_id = p_salon_id)
      or exists (select 1 from public.appointment_series r where r.service_id = p_service_id)
    into v_used;

  if v_used then
    update public.services
       set active = false, online_bookable = false
     where id = p_service_id and salon_id = p_salon_id;
    if not found then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    return 'archived';
  end if;

  delete from public.services where id = p_service_id and salon_id = p_salon_id;
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return 'deleted';
end;
$$;

revoke all on function public.delete_service(uuid, uuid) from public, anon;
grant execute on function public.delete_service(uuid, uuid) to authenticated;
