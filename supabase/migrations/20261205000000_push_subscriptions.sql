-- Avisos push al salón (RF-44; ADR 0022): una suscripción por navegador o móvil de cada persona.
-- - La suscripción (endpoint y claves) es un secreto: quien la tenga puede enviar avisos a ese
--   dispositivo. Por eso cada persona solo ve y borra las suyas, y la web las lee con la clave
--   secreta, solo en servidor, para enviar el aviso.
-- - Un dispositivo (endpoint) pertenece a una sola cuenta a la vez: si otra persona entra en el
--   mismo navegador y activa los avisos, la suscripción pasa a ella.
-- - No se guarda nada que identifique a la persona más allá de su cuenta: ni agente de usuario ni IP.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth_secret text not null,
  locale text not null default 'es',
  created_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_key unique (endpoint),
  -- Solo los servicios de avisos de los navegadores (Chrome y Edge antiguo: FCM; Firefox:
  -- Mozilla; Safari: Apple; Edge: Windows). Sin puertos, sin IP y sin otros hosts: el servidor
  -- hace una petición a esta dirección, y no debe poder apuntar a ningún otro sitio (SSRF).
  constraint push_subscriptions_endpoint_check check (
    endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[^[:space:]]*$' and char_length(endpoint) <= 2048
  ),
  -- Claves en base64url: p256dh es un punto P-256 sin comprimir (65 bytes) y auth, 16 bytes
  -- (RFC 8291, sección 3.1).
  constraint push_subscriptions_p256dh_check check (p256dh ~ '^[A-Za-z0-9_-]{86,88}$'),
  constraint push_subscriptions_auth_secret_check check (auth_secret ~ '^[A-Za-z0-9_-]{22,24}$'),
  constraint push_subscriptions_locale_check check (locale ~ '^[a-z]{2,3}$')
);

comment on table public.push_subscriptions is
  'Dispositivos de cada persona que reciben avisos push (RF-44). Secreto: solo el servidor las lee para enviar.';

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from anon, authenticated;
-- Las claves no se leen desde el navegador: solo se ve qué dispositivos hay.
grant select (id, user_id, endpoint, locale, created_at), delete on table public.push_subscriptions to authenticated;

create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy push_subscriptions_delete on public.push_subscriptions
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Alta o traspaso de un dispositivo a la cuenta que llama. No hay política de insert: solo se
-- crea con esta función, que fija el user_id con la sesión y nunca con un dato del cliente.
create function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth_secret text,
  p_locale text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  -- Quien puede recibir avisos es quien pertenece a algún salón (propietaria, recepción o profesional).
  if not exists (select 1 from public.memberships m where m.user_id = v_user) then
    raise exception 'not a salon member' using errcode = '42501';
  end if;
  -- Como mucho 10 dispositivos por persona: se descartan los más antiguos.
  delete from public.push_subscriptions d
  where d.user_id = v_user
    and d.endpoint <> p_endpoint
    and d.id not in (
      select x.id from public.push_subscriptions x
      where x.user_id = v_user and x.endpoint <> p_endpoint
      order by x.created_at desc limit 9
    );
  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth_secret, locale)
  values (v_user, p_endpoint, p_p256dh, p_auth_secret, p_locale)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth_secret = excluded.auth_secret,
        locale = excluded.locale
    -- Un dispositivo ajeno solo pasa a esta cuenta si trae las mismas claves, o sea, si es el
    -- mismo navegador. Quien solo conoce el endpoint no puede quitárselo a su dueño.
    where s.user_id = v_user
       or (s.p256dh = excluded.p256dh and s.auth_secret = excluded.auth_secret);
end;
$$;

revoke all on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;
