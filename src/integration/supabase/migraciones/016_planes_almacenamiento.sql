-- 016: modelo de negocio por almacenamiento.
-- Gratis: 100 MB y 20 mensajes al asistente por dia. Plus ($2/mes): 2 GB y asistente ilimitado.
-- Pro ($5/mes): 10 GB y asistente ilimitado. Reemplaza al modelo por horas de 012/013:
-- el MCP ya no se bloquea por tiempo; se bloquea guardar cuando se llena el almacenamiento.

-- Planes: una sola fuente de verdad en la base.
create or replace function plan_limites(p_plan text)
returns jsonb
language sql
immutable
as $$
  select case p_plan
    when 'plus' then jsonb_build_object('plan', 'plus', 'bytes', 2::bigint * 1024 * 1024 * 1024, 'mensajesDia', null)
    when 'pro'  then jsonb_build_object('plan', 'pro',  'bytes', 10::bigint * 1024 * 1024 * 1024, 'mensajesDia', null)
    else             jsonb_build_object('plan', 'gratis', 'bytes', 100::bigint * 1024 * 1024, 'mensajesDia', 20)
  end;
$$;

-- Suscripciones pagadas con Stripe. vigente_hasta = fin del periodo pagado.
create table if not exists suscripciones (
  email text primary key check (email = lower(email)),
  plan text not null check (plan in ('plus', 'pro')),
  referencia text not null unique,
  stripe_subscription_id text,
  vigente_hasta timestamptz not null,
  actualizado_en timestamptz not null default now()
);
alter table suscripciones enable row level security;

create or replace function plan_de_email(p_email text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select plan from suscripciones where email = lower(trim(p_email)) and vigente_hasta > now()),
    'gratis');
$$;

-- Bytes que ocupa el estudiante: texto de sus notas + archivos subidos.
create or replace function almacenamiento_usado(p_estudiante text)
returns bigint
language sql
stable
security definer
set search_path = public, storage
as $$
  select
    coalesce((select sum(octet_length(content) + octet_length(metadata::text)) from public.notas where estudiante = p_estudiante), 0)
    + coalesce((select sum((o.metadata ->> 'size')::bigint)
                from public.archivos a
                join storage.objects o on o.bucket_id = 'material' and o.name = a.ruta_storage
                where a.estudiante = p_estudiante), 0);
$$;

-- Mensajes enviados hoy al asistente (hora de Ecuador).
create or replace function mensajes_asistente_hoy(p_estudiante text)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
  from mensajes m
  join conversaciones c on c.id = m.conversacion_id
  where c.estudiante = p_estudiante
    and m.rol = 'estudiante'
    and (m.creado_en at time zone 'America/Guayaquil')::date = (now() at time zone 'America/Guayaquil')::date;
$$;

-- Estado del plan de un estudiante (lo usan la web y la Edge Function).
create or replace function estado_plan(p_estudiante text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text;
  v_limites jsonb;
begin
  select email into v_email from usuarios where estudiante = p_estudiante;
  v_limites := plan_limites(plan_de_email(coalesce(v_email, '')));
  return jsonb_build_object(
    'plan', v_limites ->> 'plan',
    'bytesUsados', almacenamiento_usado(p_estudiante),
    'bytesLimite', (v_limites ->> 'bytes')::bigint,
    'mensajesHoy', mensajes_asistente_hoy(p_estudiante),
    'mensajesDia', (v_limites -> 'mensajesDia'),
    'vigenteHasta', (select vigente_hasta from suscripciones where email = v_email and vigente_hasta > now()),
    'renuevaEn', (((now() at time zone 'America/Guayaquil')::date + 1)::timestamp) at time zone 'America/Guayaquil');
end;
$$;

-- Para la web: el plan del estudiante con sesion iniciada.
create or replace function mi_plan()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_estudiante text;
begin
  select estudiante into v_estudiante from usuarios
  where email = lower(trim(coalesce(auth.jwt() ->> 'email', ''))) and activo;
  if v_estudiante is null then
    return jsonb_build_object('plan', 'gratis', 'bytesUsados', 0, 'bytesLimite', (plan_limites('gratis') ->> 'bytes')::bigint,
      'mensajesHoy', 0, 'mensajesDia', plan_limites('gratis') -> 'mensajesDia', 'vigenteHasta', null,
      'renuevaEn', (((now() at time zone 'America/Guayaquil')::date + 1)::timestamp) at time zone 'America/Guayaquil');
  end if;
  return estado_plan(v_estudiante);
end;
$$;

-- Lo llama el endpoint de Stripe (service_role) al confirmar el pago. Idempotente por referencia.
create or replace function activar_suscripcion(p_email text, p_plan text, p_referencia text, p_subscription text, p_vigente_hasta timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_plan not in ('plus', 'pro') then
    raise exception 'Plan invalido: %', p_plan;
  end if;
  insert into suscripciones (email, plan, referencia, stripe_subscription_id, vigente_hasta)
  values (lower(trim(p_email)), p_plan, p_referencia, p_subscription, p_vigente_hasta)
  on conflict (email) do update
    set plan = excluded.plan, referencia = excluded.referencia,
        stripe_subscription_id = excluded.stripe_subscription_id,
        vigente_hasta = greatest(suscripciones.vigente_hasta, excluded.vigente_hasta),
        actualizado_en = now()
  where suscripciones.referencia <> excluded.referencia;
  return jsonb_build_object('plan', plan_de_email(p_email),
    'vigenteHasta', (select vigente_hasta from suscripciones where email = lower(trim(p_email))));
end;
$$;

-- Bloquea guardar cuando el estudiante llena su almacenamiento.
-- Una nota que reemplaza a otra con la misma ruta solo cuenta la diferencia.
create or replace function validar_almacenamiento_nota()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado jsonb := estado_plan(new.estudiante);
  v_nuevo bigint := octet_length(new.content) + octet_length(new.metadata::text);
begin
  if (v_estado ->> 'bytesUsados')::bigint + v_nuevo > (v_estado ->> 'bytesLimite')::bigint then
    raise exception 'almacenamiento_lleno: el plan % de % ya no tiene espacio. Amplialo en la web de OpenMind (Precios).',
      v_estado ->> 'plan', new.estudiante
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Se ejecuta despues de asignar_estudiante y de reemplazar_nota_existente (orden alfabetico).
drop trigger if exists notas_validar_almacenamiento on notas;
create trigger notas_validar_almacenamiento
before insert on notas
for each row execute function validar_almacenamiento_nota();

create or replace function validar_almacenamiento_archivo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado jsonb := estado_plan(new.estudiante);
begin
  if (v_estado ->> 'bytesUsados')::bigint > (v_estado ->> 'bytesLimite')::bigint then
    raise exception 'almacenamiento_lleno: el plan % de % ya no tiene espacio. Amplialo en la web de OpenMind (Precios).',
      v_estado ->> 'plan', new.estudiante
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists archivos_validar_almacenamiento on archivos;
create trigger archivos_validar_almacenamiento
before insert on archivos
for each row execute function validar_almacenamiento_archivo();

-- El MCP ya no se limita por tiempo: se sigue registrando el uso, pero siempre se permite.
create or replace function consumir_uso_mcp(p_herramienta text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
begin
  if v_email = '' then
    return jsonb_build_object('permitido', false, 'motivo', 'sin_sesion');
  end if;
  insert into uso_mcp (email, herramienta, segundos) values (v_email, p_herramienta, 0);
  return jsonb_build_object('permitido', true);
end;
$$;

revoke execute on function plan_de_email(text), almacenamiento_usado(text), mensajes_asistente_hoy(text),
  estado_plan(text), activar_suscripcion(text, text, text, text, timestamptz),
  validar_almacenamiento_nota(), validar_almacenamiento_archivo() from public, anon, authenticated;
grant execute on function plan_de_email(text), almacenamiento_usado(text), mensajes_asistente_hoy(text),
  estado_plan(text), activar_suscripcion(text, text, text, text, timestamptz) to service_role;
revoke execute on function mi_plan() from public, anon;
grant execute on function mi_plan() to authenticated;
