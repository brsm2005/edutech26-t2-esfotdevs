-- 014: historial del chat del asistente (fork del asistente con avatar)
-- Cada conversación es de un estudiante; cada mensaje guarda qué notas usó la respuesta.

create table if not exists conversaciones (
  id uuid primary key default gen_random_uuid(),
  estudiante text not null references usuarios (estudiante) on delete cascade,
  titulo text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists conversaciones_estudiante_idx on conversaciones (estudiante, actualizado_en desc);

create table if not exists mensajes (
  id bigint generated always as identity primary key,
  conversacion_id uuid not null references conversaciones (id) on delete cascade,
  rol text not null check (rol in ('estudiante', 'asistente')),
  contenido text not null,
  notas_usadas jsonb not null default '[]',
  creado_en timestamptz not null default now()
);
create index if not exists mensajes_conversacion_idx on mensajes (conversacion_id, creado_en);

alter table conversaciones enable row level security;
alter table mensajes enable row level security;

-- Estudiante de la sesión actual, sin crear usuarios (solo lectura).
create or replace function estudiante_actual()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select estudiante from usuarios
  where email = lower(trim(coalesce(auth.jwt() ->> 'email', ''))) and activo;
$$;

revoke execute on function estudiante_actual() from public, anon;
grant execute on function estudiante_actual() to authenticated;

-- La web solo puede leer y borrar su propio historial; escribir lo hace la Edge Function (service_role).
drop policy if exists conversaciones_propias on conversaciones;
create policy conversaciones_propias on conversaciones
  for select to authenticated using (estudiante = estudiante_actual());

drop policy if exists conversaciones_borrar_propias on conversaciones;
create policy conversaciones_borrar_propias on conversaciones
  for delete to authenticated using (estudiante = estudiante_actual());

drop policy if exists mensajes_propios on mensajes;
create policy mensajes_propios on mensajes
  for select to authenticated using (
    exists (select 1 from conversaciones c
            where c.id = mensajes.conversacion_id and c.estudiante = estudiante_actual()));

grant select, delete on conversaciones to authenticated;
grant select on mensajes to authenticated;
