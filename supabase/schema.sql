-- ============================================================
-- Almacén Diana G 🐝 — Esquema de base de datos (PostgreSQL / Supabase)
-- ------------------------------------------------------------
-- Multi-tenant con seguridad a nivel de fila (RLS).
-- Modelo "plano": cada registro guarda su fecha (sin tabla de días).
-- Ejecuta este script completo en: Supabase → SQL Editor → Run.
-- ============================================================

-- ---------- Tipos ----------
do $$ begin
  create type rol_miembro as enum ('dueño', 'admin', 'empleado');
exception when duplicate_object then null; end $$;

do $$ begin
  create type metodo_pago as enum ('efectivo', 'nequi', 'daviplata', 'tarjeta', 'credito', 'sistecredito', 'addi');
exception when duplicate_object then null; end $$;

do $$ begin
  create type tipo_apartado as enum ('apartado', 'pedido');
exception when duplicate_object then null; end $$;

do $$ begin
  create type estado_apartado as enum ('pendiente', 'completado');
exception when duplicate_object then null; end $$;

-- ---------- Tablas ----------

create table if not exists public.negocios (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null,
  dueno_id   uuid not null references auth.users(id) on delete cascade,
  creado_en  timestamptz not null default now()
);

create table if not exists public.miembros (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  usuario_id  uuid not null references auth.users(id) on delete cascade,
  rol         rol_miembro not null default 'empleado',
  creado_en   timestamptz not null default now(),
  unique (negocio_id, usuario_id)
);

create table if not exists public.ventas (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  fecha       date not null,
  metodo      metodo_pago not null,
  monto       bigint not null check (monto >= 0),
  creado_por  uuid references auth.users(id),
  creado_en   timestamptz not null default now()
);

create table if not exists public.gastos (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  fecha       date not null,
  concepto    text not null,
  monto       bigint not null check (monto >= 0),
  creado_por  uuid references auth.users(id),
  creado_en   timestamptz not null default now()
);

create table if not exists public.entradas (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  fecha       date not null,
  concepto    text not null,
  monto       bigint not null check (monto >= 0),
  creado_por  uuid references auth.users(id),
  creado_en   timestamptz not null default now()
);

create table if not exists public.apartados (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  tipo         tipo_apartado not null default 'apartado',
  descripcion  text not null default '',
  fecha        date not null,
  cliente      text not null,
  telefono     text not null default '',
  valor_total  bigint not null default 0 check (valor_total >= 0),
  estado       estado_apartado not null default 'pendiente',
  conseguido   boolean not null default false,
  entregado    boolean not null default false,
  creado_por   uuid references auth.users(id),
  creado_en    timestamptz not null default now()
);

create table if not exists public.abonos (
  id           uuid primary key default gen_random_uuid(),
  apartado_id  uuid not null references public.apartados(id) on delete cascade,
  fecha        date not null,
  monto        bigint not null check (monto >= 0),
  metodo       metodo_pago not null default 'efectivo',
  creado_en    timestamptz not null default now()
);

create table if not exists public.metas (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  anio        int not null,
  mes         int not null check (mes between 1 and 12),
  monto_meta  bigint not null check (monto_meta >= 0),
  unique (negocio_id, anio, mes)
);

create table if not exists public.cuadres (
  id               uuid primary key default gen_random_uuid(),
  negocio_id       uuid not null references public.negocios(id) on delete cascade,
  fecha            date not null,
  efectivo_real    bigint not null default 0,   -- efectivo contado hoy en la caja
  base_siguiente   bigint not null default 0,   -- (sin uso; se conserva por compatibilidad)
  cuadrado         boolean,                      -- true = cuadró (verde), false = no cuadró (rojo)
  diferencia       bigint not null default 0,   -- diferencia cuando NO cuadró (±)
  creado_por       uuid references auth.users(id),
  creado_en        timestamptz not null default now(),
  unique (negocio_id, fecha)
);

-- ---------- Índices ----------
create index if not exists idx_miembros_usuario on public.miembros(usuario_id);
create index if not exists idx_ventas_neg_fecha  on public.ventas(negocio_id, fecha);
create index if not exists idx_gastos_neg_fecha  on public.gastos(negocio_id, fecha);
create index if not exists idx_entradas_neg_fecha on public.entradas(negocio_id, fecha);
create index if not exists idx_apartados_negocio on public.apartados(negocio_id, estado);
create index if not exists idx_abonos_apartado   on public.abonos(apartado_id);
create index if not exists idx_cuadres_neg_fecha on public.cuadres(negocio_id, fecha);

-- ============================================================
-- Funciones de seguridad
-- ============================================================

create or replace function public.es_miembro(negocio uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.miembros
    where negocio_id = negocio and usuario_id = auth.uid()
  );
$$;

create or replace function public.es_admin(negocio uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.miembros
    where negocio_id = negocio and usuario_id = auth.uid() and rol in ('dueño', 'admin')
  );
$$;

create or replace function public.negocio_de_apartado(ap uuid)
returns uuid language sql security definer stable set search_path = public as $$
  select negocio_id from public.apartados where id = ap;
$$;

-- Al crear un negocio, el creador se vuelve dueño automáticamente.
create or replace function public.registrar_dueno()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.miembros (negocio_id, usuario_id, rol)
  values (new.id, new.dueno_id, 'dueño');
  return new;
end;
$$;

drop trigger if exists trg_registrar_dueno on public.negocios;
create trigger trg_registrar_dueno
  after insert on public.negocios
  for each row execute function public.registrar_dueno();

-- ============================================================
-- Row Level Security
-- ============================================================

alter table public.negocios  enable row level security;
alter table public.miembros  enable row level security;
alter table public.ventas    enable row level security;
alter table public.gastos    enable row level security;
alter table public.entradas  enable row level security;
alter table public.apartados enable row level security;
alter table public.abonos    enable row level security;
alter table public.metas     enable row level security;
alter table public.cuadres   enable row level security;

-- NEGOCIOS
drop policy if exists neg_select on public.negocios;
create policy neg_select on public.negocios for select using (public.es_miembro(id));
drop policy if exists neg_insert on public.negocios;
create policy neg_insert on public.negocios for insert with check (dueno_id = auth.uid());
drop policy if exists neg_update on public.negocios;
create policy neg_update on public.negocios for update using (public.es_admin(id));
drop policy if exists neg_delete on public.negocios;
create policy neg_delete on public.negocios for delete using (dueno_id = auth.uid());

-- MIEMBROS
drop policy if exists miem_select on public.miembros;
create policy miem_select on public.miembros for select using (public.es_miembro(negocio_id));
drop policy if exists miem_admin on public.miembros;
create policy miem_admin on public.miembros for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

-- VENTAS / GASTOS / ENTRADAS / APARTADOS / METAS / CUADRES (por negocio)
drop policy if exists ventas_all on public.ventas;
create policy ventas_all on public.ventas for all
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists gastos_all on public.gastos;
create policy gastos_all on public.gastos for all
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists entradas_all on public.entradas;
create policy entradas_all on public.entradas for all
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists apartados_all on public.apartados;
create policy apartados_all on public.apartados for all
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists metas_all on public.metas;
create policy metas_all on public.metas for all
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

drop policy if exists cuadres_all on public.cuadres;
create policy cuadres_all on public.cuadres for all
  using (public.es_miembro(negocio_id)) with check (public.es_miembro(negocio_id));

-- ABONOS (a través del apartado → negocio)
drop policy if exists abonos_all on public.abonos;
create policy abonos_all on public.abonos for all
  using (public.es_miembro(public.negocio_de_apartado(apartado_id)))
  with check (public.es_miembro(public.negocio_de_apartado(apartado_id)));

-- Configuración por negocio (WhatsApp del almacén, correo para códigos, etc.)
create table if not exists public.configuracion (
  negocio_id     uuid primary key references public.negocios(id) on delete cascade,
  whatsapp       text not null default '',
  correo_codigos text not null default '',
  actualizado_en timestamptz not null default now()
);
alter table public.configuracion enable row level security;
drop policy if exists config_select on public.configuracion;
create policy config_select on public.configuracion for select using (public.es_miembro(negocio_id));
drop policy if exists config_write on public.configuracion;
create policy config_write on public.configuracion for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

-- ============================================================
-- FASE 7a — Roles: admin = todo · empleado = solo HOY y solo agregar
-- ============================================================

-- Columnas para mostrar colaboradores en el panel de admin
alter table public.miembros add column if not exists email text;
alter table public.miembros add column if not exists nombre text;

-- Fecha de hoy en Bogotá (para limitar al empleado al día actual)
create or replace function public.hoy_bogota()
returns date language sql stable set search_path = public as $$
  select (now() at time zone 'America/Bogota')::date;
$$;

-- Trigger: recalcular estado del apartado cuando cambian sus abonos
-- (así el empleado puede abonar sin necesidad de permiso para editar apartados)
create or replace function public.recalcular_estado_apartado()
returns trigger language plpgsql security definer set search_path = public as $$
declare ap_id uuid; total bigint; vt bigint;
begin
  ap_id := coalesce(new.apartado_id, old.apartado_id);
  select coalesce(sum(monto), 0) into total from public.abonos where apartado_id = ap_id;
  select valor_total into vt from public.apartados where id = ap_id;
  update public.apartados
    set estado = (case when vt > 0 and total >= vt then 'completado' else 'pendiente' end)::estado_apartado
    where id = ap_id;
  return null;
end;
$$;
drop trigger if exists trg_recalc_estado on public.abonos;
create trigger trg_recalc_estado
  after insert or update or delete on public.abonos
  for each row execute function public.recalcular_estado_apartado();

-- VENTAS
drop policy if exists ventas_all on public.ventas;
drop policy if exists ventas_sel on public.ventas;
drop policy if exists ventas_ins on public.ventas;
drop policy if exists ventas_upd on public.ventas;
drop policy if exists ventas_del on public.ventas;
create policy ventas_sel on public.ventas for select using (public.es_admin(negocio_id) or (public.es_miembro(negocio_id) and fecha = public.hoy_bogota()));
create policy ventas_ins on public.ventas for insert with check (public.es_admin(negocio_id) or (public.es_miembro(negocio_id) and fecha = public.hoy_bogota()));
create policy ventas_upd on public.ventas for update using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
create policy ventas_del on public.ventas for delete using (public.es_admin(negocio_id));

-- GASTOS
drop policy if exists gastos_all on public.gastos;
drop policy if exists gastos_sel on public.gastos;
drop policy if exists gastos_ins on public.gastos;
drop policy if exists gastos_upd on public.gastos;
drop policy if exists gastos_del on public.gastos;
create policy gastos_sel on public.gastos for select using (public.es_admin(negocio_id) or (public.es_miembro(negocio_id) and fecha = public.hoy_bogota()));
create policy gastos_ins on public.gastos for insert with check (public.es_admin(negocio_id) or (public.es_miembro(negocio_id) and fecha = public.hoy_bogota()));
create policy gastos_upd on public.gastos for update using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
create policy gastos_del on public.gastos for delete using (public.es_admin(negocio_id));

-- ENTRADAS
drop policy if exists entradas_all on public.entradas;
drop policy if exists entradas_sel on public.entradas;
drop policy if exists entradas_ins on public.entradas;
drop policy if exists entradas_upd on public.entradas;
drop policy if exists entradas_del on public.entradas;
create policy entradas_sel on public.entradas for select using (public.es_admin(negocio_id) or (public.es_miembro(negocio_id) and fecha = public.hoy_bogota()));
create policy entradas_ins on public.entradas for insert with check (public.es_admin(negocio_id) or (public.es_miembro(negocio_id) and fecha = public.hoy_bogota()));
create policy entradas_upd on public.entradas for update using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
create policy entradas_del on public.entradas for delete using (public.es_admin(negocio_id));

-- APARTADOS
drop policy if exists apartados_all on public.apartados;
drop policy if exists apartados_sel on public.apartados;
drop policy if exists apartados_ins on public.apartados;
drop policy if exists apartados_upd on public.apartados;
drop policy if exists apartados_del on public.apartados;
create policy apartados_sel on public.apartados for select using (public.es_admin(negocio_id) or (public.es_miembro(negocio_id) and fecha = public.hoy_bogota()));
create policy apartados_ins on public.apartados for insert with check (public.es_admin(negocio_id) or (public.es_miembro(negocio_id) and fecha = public.hoy_bogota()));
create policy apartados_upd on public.apartados for update using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
create policy apartados_del on public.apartados for delete using (public.es_admin(negocio_id));

-- ABONOS: ver/insertar cualquier miembro (el apartado ya limita la visibilidad); borrar solo admin
drop policy if exists abonos_all on public.abonos;
drop policy if exists abonos_sel on public.abonos;
drop policy if exists abonos_ins on public.abonos;
drop policy if exists abonos_del on public.abonos;
create policy abonos_sel on public.abonos for select using (public.es_miembro(public.negocio_de_apartado(apartado_id)));
create policy abonos_ins on public.abonos for insert with check (public.es_miembro(public.negocio_de_apartado(apartado_id)));
create policy abonos_del on public.abonos for delete using (public.es_admin(public.negocio_de_apartado(apartado_id)));

-- CUADRES y METAS: solo admin
drop policy if exists cuadres_all on public.cuadres;
create policy cuadres_admin on public.cuadres for all using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
drop policy if exists metas_all on public.metas;
create policy metas_admin on public.metas for all using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

-- ============================================================
-- FASE 7b — Códigos de acceso para colaboradores
-- ============================================================
create table if not exists public.codigos (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  codigo      text not null,
  expira_en   timestamptz not null,
  creado_en   timestamptz not null default now()
);
create index if not exists idx_codigos_neg on public.codigos(negocio_id, expira_en);
alter table public.codigos enable row level security;
drop policy if exists codigos_admin on public.codigos;
create policy codigos_admin on public.codigos for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

-- El colaborador NO lee la tabla; solo valida con esta función (security definer)
create or replace function public.validar_codigo(p_negocio uuid, p_codigo text)
returns boolean language sql security definer set search_path = public as $$
  select exists (
    select 1 from public.codigos
    where negocio_id = p_negocio and codigo = p_codigo and expira_en > now()
      and public.es_miembro(p_negocio)
  );
$$;
grant execute on function public.validar_codigo(uuid, text) to anon, authenticated;

-- ============================================================
-- FASE 7c — Registro de hora (entrada) + nómina
-- ============================================================

-- Salario mínimo mensual (base para el descuento por retraso)
alter table public.configuracion add column if not exists salario_minimo bigint not null default 0;

-- Vincular un gasto con el empleado al que se le pagó (nómina)
alter table public.gastos add column if not exists empleado_id uuid references auth.users(id);

-- Registro de entrada del empleado (una por día)
create table if not exists public.registros_hora (
  id            uuid primary key default gen_random_uuid(),
  negocio_id    uuid not null references public.negocios(id) on delete cascade,
  usuario_id    uuid not null references auth.users(id) on delete cascade,
  fecha         date not null,
  hora_entrada  timestamptz not null default now(),
  minutos_tarde int not null default 0,
  descuento     bigint not null default 0,
  creado_en     timestamptz not null default now(),
  unique (negocio_id, usuario_id, fecha)
);
create index if not exists idx_registros_hora_neg on public.registros_hora(negocio_id, fecha);

alter table public.registros_hora enable row level security;
-- El empleado ve solo lo suyo; el admin ve todo el negocio
drop policy if exists rh_sel on public.registros_hora;
create policy rh_sel on public.registros_hora for select
  using (public.es_admin(negocio_id) or usuario_id = auth.uid());
-- El insert real lo hace la función (security definer); esta política es de respaldo
drop policy if exists rh_ins on public.registros_hora;
create policy rh_ins on public.registros_hora for insert
  with check (usuario_id = auth.uid() and public.es_miembro(negocio_id) and fecha = public.hoy_bogota());

-- Registrar la entrada de hoy. Horario 9:00 am, tolerancia hasta 9:15.
-- Después de las 9:15 se descuenta cada minuto según el salario mínimo
-- (jornada 9am–9pm = 12 h, 30 días → salario / (30*12*60) por minuto).
create or replace function public.registrar_entrada(p_negocio uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  uid          uuid := auth.uid();
  hoy          date := public.hoy_bogota();
  ahora_local  timestamp := (now() at time zone 'America/Bogota');
  limite       timestamp := date_trunc('day', ahora_local) + time '09:15';
  mins         int := 0;
  desc_val     bigint := 0;
  sal          bigint := 0;
  ya           public.registros_hora;
begin
  if uid is null or not public.es_miembro(p_negocio) then
    return json_build_object('error', 'No autorizado');
  end if;

  select * into ya from public.registros_hora
    where negocio_id = p_negocio and usuario_id = uid and fecha = hoy;
  if found then
    return json_build_object(
      'error', 'Ya registraste tu entrada hoy',
      'minutosTarde', ya.minutos_tarde,
      'descuento', ya.descuento,
      'hora', to_char(ya.hora_entrada at time zone 'America/Bogota', 'HH12:MI AM')
    );
  end if;

  if ahora_local > limite then
    mins := ceil(extract(epoch from (ahora_local - limite)) / 60.0)::int;
    select coalesce(salario_minimo, 0) into sal from public.configuracion where negocio_id = p_negocio;
    desc_val := round(coalesce(sal, 0)::numeric / (30 * 12 * 60) * mins)::bigint;
  end if;

  insert into public.registros_hora (negocio_id, usuario_id, fecha, hora_entrada, minutos_tarde, descuento)
    values (p_negocio, uid, hoy, now(), mins, desc_val);

  return json_build_object(
    'minutosTarde', mins,
    'descuento', desc_val,
    'hora', to_char(ahora_local, 'HH12:MI AM')
  );
end;
$$;
grant execute on function public.registrar_entrada(uuid) to authenticated;

-- ============================================================
-- FASE 7d — Sincronía en tiempo real · firma de pagos · corrección de entradas
-- ============================================================

-- Firma del empleado (data URL) al recibir un pago de nómina
alter table public.gastos add column if not exists firma text;

-- Entrada anulada por el admin (sigue bloqueando el reintento del día)
alter table public.registros_hora add column if not exists anulada boolean not null default false;

-- El admin puede corregir entradas (marcar "llegó a tiempo" / anular).
-- No hay política de DELETE: así la entrada del día no se puede borrar de verdad
-- y el empleado no puede volver a registrarla.
drop policy if exists rh_upd on public.registros_hora;
create policy rh_upd on public.registros_hora for update
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

-- Realtime: publicar los cambios de estas tablas para sincronizar dispositivos.
-- (RLS sigue decidiendo qué filas recibe cada usuario.)
do $$
declare t text;
begin
  foreach t in array array['ventas','gastos','entradas','apartados','abonos','cuadres','metas','registros_hora','configuracion']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ============================================================
-- FASE 7e — Candado de entrada · eliminar entrada · tareas para colaboradores
-- ============================================================

-- Candado inmutable: registra que un empleado ya marcó entrada un día.
-- No tiene políticas de UPDATE/DELETE, así el registro del día no se puede
-- "reabrir" aunque el admin borre o anule la entrada visible.
create table if not exists public.entradas_lock (
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  usuario_id  uuid not null references auth.users(id) on delete cascade,
  fecha       date not null,
  creado_en   timestamptz not null default now(),
  primary key (negocio_id, usuario_id, fecha)
);
alter table public.entradas_lock enable row level security;
drop policy if exists elock_sel on public.entradas_lock;
create policy elock_sel on public.entradas_lock for select
  using (public.es_admin(negocio_id) or usuario_id = auth.uid());
-- Rellenar el candado con las entradas que ya existían
insert into public.entradas_lock (negocio_id, usuario_id, fecha)
  select negocio_id, usuario_id, fecha from public.registros_hora
  on conflict do nothing;

-- El admin puede borrar el registro visible de una entrada (el candado queda)
drop policy if exists rh_del on public.registros_hora;
create policy rh_del on public.registros_hora for delete using (public.es_admin(negocio_id));

-- Registrar entrada v2: usa el candado inmutable.
create or replace function public.registrar_entrada(p_negocio uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  uid          uuid := auth.uid();
  hoy          date := public.hoy_bogota();
  ahora_local  timestamp := (now() at time zone 'America/Bogota');
  limite       timestamp := date_trunc('day', ahora_local) + time '09:15';
  mins         int := 0;
  desc_val     bigint := 0;
  sal          bigint := 0;
begin
  if uid is null or not public.es_miembro(p_negocio) then
    return json_build_object('error', 'No autorizado');
  end if;

  if exists (select 1 from public.entradas_lock where negocio_id = p_negocio and usuario_id = uid and fecha = hoy) then
    return json_build_object('error', 'Ya registraste tu entrada hoy');
  end if;

  if ahora_local > limite then
    mins := ceil(extract(epoch from (ahora_local - limite)) / 60.0)::int;
    select coalesce(salario_minimo, 0) into sal from public.configuracion where negocio_id = p_negocio;
    desc_val := round(coalesce(sal, 0)::numeric / (30 * 12 * 60) * mins)::bigint;
  end if;

  insert into public.entradas_lock (negocio_id, usuario_id, fecha) values (p_negocio, uid, hoy);
  insert into public.registros_hora (negocio_id, usuario_id, fecha, hora_entrada, minutos_tarde, descuento)
    values (p_negocio, uid, hoy, now(), mins, desc_val);

  return json_build_object('minutosTarde', mins, 'descuento', desc_val, 'hora', to_char(ahora_local, 'HH12:MI AM'));
end;
$$;

-- Tareas / notas que el admin asigna a cada colaborador
create table if not exists public.tareas (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  usuario_id   uuid not null references auth.users(id) on delete cascade,
  fecha        date not null,
  descripcion  text not null,
  progreso     int not null default 0 check (progreso between 0 and 100),
  completada   boolean not null default false,
  creado_por   uuid references auth.users(id),
  creado_en    timestamptz not null default now()
);
create index if not exists idx_tareas_neg on public.tareas(negocio_id, usuario_id, fecha);
alter table public.tareas enable row level security;
-- Admin: CRUD completo. Empleado: ve y actualiza (avance) solo las suyas de HOY.
drop policy if exists tareas_admin on public.tareas;
create policy tareas_admin on public.tareas for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
drop policy if exists tareas_emp_sel on public.tareas;
create policy tareas_emp_sel on public.tareas for select
  using (usuario_id = auth.uid() and fecha = public.hoy_bogota());
drop policy if exists tareas_emp_upd on public.tareas;
create policy tareas_emp_upd on public.tareas for update
  using (usuario_id = auth.uid() and fecha = public.hoy_bogota())
  with check (usuario_id = auth.uid() and fecha = public.hoy_bogota());

-- Realtime para las tareas (sincronía admin ↔ empleado)
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tareas') then
    alter publication supabase_realtime add table public.tareas;
  end if;
end $$;

-- ============================================================
-- FASE 7f — Gastos mensuales (fijos) · solo admin
-- ============================================================
create table if not exists public.gastos_mensuales (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  fecha       date not null,
  concepto    text not null,
  monto       bigint not null check (monto >= 0),
  metodo      text not null default 'efectivo', -- efectivo | nequi | daviplata | otros
  metodo_otro text,                              -- nombre cuando metodo = 'otros'
  creado_por  uuid references auth.users(id),
  creado_en   timestamptz not null default now()
);
-- Por si la tabla ya existía sin estas columnas:
alter table public.gastos_mensuales add column if not exists metodo text not null default 'efectivo';
alter table public.gastos_mensuales add column if not exists metodo_otro text;
create index if not exists idx_gastos_mensuales_neg on public.gastos_mensuales(negocio_id, fecha);
alter table public.gastos_mensuales enable row level security;
-- Solo el admin (dueño/admin) puede ver y administrar los gastos mensuales.
drop policy if exists gm_admin on public.gastos_mensuales;
create policy gm_admin on public.gastos_mensuales for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

-- Realtime para gastos mensuales
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gastos_mensuales') then
    alter publication supabase_realtime add table public.gastos_mensuales;
  end if;
end $$;

-- ============================================================
-- Fase 7g: Pedidos — lugar donde se consigue (tablero por lugar)
-- Solo AGREGA una columna opcional; no modifica ni borra datos.
-- ============================================================
alter table public.apartados add column if not exists lugar text;

-- ============================================================
-- Fase 7h: Recibos de venta (imagen para enviar por WhatsApp)
-- Solo AGREGA una tabla nueva y una columna opcional. No modifica ventas.
-- ============================================================
alter table public.configuracion add column if not exists politica_recibo text;
-- Fase 7i: segundo número de WhatsApp del almacén
alter table public.configuracion add column if not exists whatsapp2 text;

create table if not exists public.recibos (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  numero      int  not null,                 -- consecutivo por negocio (0001, 0002…)
  venta_id    uuid,                           -- venta asociada (sin FK: borrar el recibo no toca la venta)
  fecha       date not null default public.hoy_bogota(),
  cliente     text not null default '',
  telefono    text not null default '',
  detalle     text not null default '',
  metodo      text not null default 'efectivo',
  total       bigint not null default 0,
  atendio     text not null default '',
  reclamo     text,                           -- nota de reclamo / cambio
  reclamo_en  timestamptz,
  creado_por  uuid references auth.users(id) default auth.uid(),
  creado_en   timestamptz not null default now(),
  unique (negocio_id, numero)
);
create index if not exists idx_recibos_neg_fecha on public.recibos(negocio_id, fecha);
alter table public.recibos enable row level security;
-- Solo el administrador ve y maneja los recibos.
drop policy if exists recibos_admin on public.recibos;
create policy recibos_admin on public.recibos for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
grant select, insert, update, delete on public.recibos to authenticated;
grant all on public.recibos to service_role;

-- Crea un recibo con el siguiente número consecutivo del negocio (sin choques entre dispositivos).
create or replace function public.crear_recibo(
  p_id uuid, p_negocio uuid, p_venta uuid, p_fecha date,
  p_cliente text, p_telefono text, p_detalle text, p_metodo text, p_total bigint, p_atendio text
) returns public.recibos
language plpgsql security definer set search_path = public as $$
declare
  r public.recibos;
  n int;
begin
  if not public.es_admin(p_negocio) then
    raise exception 'Solo el administrador puede crear recibos';
  end if;
  -- Idempotente: si ya existe (reintento), devolverlo tal cual.
  select * into r from public.recibos where id = p_id;
  if found then return r; end if;
  perform pg_advisory_xact_lock(hashtext('recibos-' || p_negocio::text));
  select coalesce(max(numero), 0) + 1 into n from public.recibos where negocio_id = p_negocio;
  insert into public.recibos (id, negocio_id, numero, venta_id, fecha, cliente, telefono, detalle, metodo, total, atendio, creado_por)
  values (p_id, p_negocio, n, p_venta, coalesce(p_fecha, public.hoy_bogota()), coalesce(p_cliente, ''), coalesce(p_telefono, ''),
          coalesce(p_detalle, ''), coalesce(p_metodo, 'efectivo'), coalesce(p_total, 0), coalesce(p_atendio, ''), auth.uid())
  returning * into r;
  return r;
end $$;
grant execute on function public.crear_recibo(uuid, uuid, uuid, date, text, text, text, text, bigint, text) to authenticated;

-- Fase 7j: link público del recibo (para la vista previa en WhatsApp).
-- Solo devuelve UN recibo si se conoce su id (uuid imposible de adivinar).
create or replace function public.recibo_publico(p_id uuid)
returns json language sql security definer stable set search_path = public as $$
  select json_build_object(
    'id', r.id, 'numero', r.numero, 'fecha', r.fecha, 'cliente', r.cliente, 'telefono', r.telefono,
    'detalle', r.detalle, 'metodo', r.metodo, 'total', r.total, 'atendio', r.atendio, 'creado_en', r.creado_en,
    'negocio', n.nombre, 'politica', c.politica_recibo, 'whatsapp', c.whatsapp)
  from public.recibos r
  join public.negocios n on n.id = r.negocio_id
  left join public.configuracion c on c.negocio_id = r.negocio_id
  where r.id = p_id;
$$;
grant execute on function public.recibo_publico(uuid) to anon, authenticated;

-- Fase 7k: calificación del cliente en el recibo (1 a 5 estrellas + comentario)
alter table public.recibos add column if not exists calificacion smallint;
alter table public.recibos add column if not exists comentario text;
alter table public.recibos add column if not exists calificado_en timestamptz;

create or replace function public.calificar_recibo(p_id uuid, p_estrellas int, p_comentario text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_estrellas is null or p_estrellas < 1 or p_estrellas > 5 then return false; end if;
  -- Solo se puede calificar una vez
  update public.recibos
     set calificacion = p_estrellas,
         comentario = nullif(left(coalesce(p_comentario, ''), 500), ''),
         calificado_en = now()
   where id = p_id and calificacion is null;
  return found;
end $$;
grant execute on function public.calificar_recibo(uuid, int, text) to anon, authenticated;

create or replace function public.recibo_publico(p_id uuid)
returns json language sql security definer stable set search_path = public as $$
  select json_build_object(
    'id', r.id, 'numero', r.numero, 'fecha', r.fecha, 'cliente', r.cliente, 'telefono', r.telefono,
    'detalle', r.detalle, 'metodo', r.metodo, 'total', r.total, 'atendio', r.atendio, 'creado_en', r.creado_en,
    'calificacion', r.calificacion, 'comentario', r.comentario,
    'negocio', n.nombre, 'politica', c.politica_recibo, 'whatsapp', c.whatsapp)
  from public.recibos r
  join public.negocios n on n.id = r.negocio_id
  left join public.configuracion c on c.negocio_id = r.negocio_id
  where r.id = p_id;
$$;
grant execute on function public.recibo_publico(uuid) to anon, authenticated;

-- Fase 7l: Proveedores y cuentas por pagar (solo administrador)
-- Solo AGREGA tablas nuevas. No modifica ventas, gastos ni pedidos.
-- ============================================================
create table if not exists public.proveedores (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  nombre      text not null,
  telefono    text not null default '',
  notas       text not null default '',
  creado_en   timestamptz not null default now()
);
create table if not exists public.cuentas_pagar (
  id           uuid primary key default gen_random_uuid(),
  negocio_id   uuid not null references public.negocios(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id) on delete cascade,
  fecha        date not null default public.hoy_bogota(),
  vence        date,
  concepto     text not null default '',
  monto        bigint not null default 0,
  creado_en    timestamptz not null default now()
);
create table if not exists public.pagos_proveedor (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  cuenta_id   uuid not null references public.cuentas_pagar(id) on delete cascade,
  fecha       date not null default public.hoy_bogota(),
  monto       bigint not null default 0,
  metodo      text not null default 'efectivo',
  creado_en   timestamptz not null default now()
);
create index if not exists idx_proveedores_neg on public.proveedores(negocio_id);
create index if not exists idx_cuentas_pagar_neg on public.cuentas_pagar(negocio_id);
create index if not exists idx_pagos_proveedor_cuenta on public.pagos_proveedor(cuenta_id);
alter table public.proveedores enable row level security;
alter table public.cuentas_pagar enable row level security;
alter table public.pagos_proveedor enable row level security;
drop policy if exists proveedores_admin on public.proveedores;
create policy proveedores_admin on public.proveedores for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
drop policy if exists cuentas_pagar_admin on public.cuentas_pagar;
create policy cuentas_pagar_admin on public.cuentas_pagar for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
drop policy if exists pagos_proveedor_admin on public.pagos_proveedor;
create policy pagos_proveedor_admin on public.pagos_proveedor for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
grant select, insert, update, delete on public.proveedores, public.cuentas_pagar, public.pagos_proveedor to authenticated;
grant all on public.proveedores, public.cuentas_pagar, public.pagos_proveedor to service_role;

-- Fase 7m: calificaciones en tiempo real (recibos en Realtime)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'recibos') then
    alter publication supabase_realtime add table public.recibos;
  end if;
end $$;
-- Que la API vea de inmediato las tablas nuevas
notify pgrst, 'reload schema';

-- Fase 7n: recibos para apartados y pedidos (separados de las ventas)
-- Solo AGREGA columnas; los recibos existentes quedan como "venta".
alter table public.recibos add column if not exists tipo text not null default 'venta';
alter table public.recibos add column if not exists apartado_id uuid;
alter table public.recibos add column if not exists abonado bigint;
create index if not exists idx_recibos_apartado on public.recibos(apartado_id);
create or replace function public.recibo_publico(p_id uuid)
returns json language sql security definer stable set search_path = public as $$
  select json_build_object(
    'id', r.id, 'numero', r.numero, 'fecha', r.fecha, 'cliente', r.cliente, 'telefono', r.telefono,
    'detalle', r.detalle, 'metodo', r.metodo, 'total', r.total, 'atendio', r.atendio, 'creado_en', r.creado_en,
    'calificacion', r.calificacion, 'comentario', r.comentario, 'tipo', r.tipo, 'abonado', r.abonado,
    'negocio', n.nombre, 'politica', c.politica_recibo, 'whatsapp', c.whatsapp)
  from public.recibos r join public.negocios n on n.id = r.negocio_id
  left join public.configuracion c on c.negocio_id = r.negocio_id
  where r.id = p_id;
$$;
grant execute on function public.recibo_publico(uuid) to anon, authenticated;
notify pgrst, 'reload schema';

-- ============================================================
-- Fase 7o: Nómina por días trabajados (solo administrador)
-- Módulo aparte: no modifica la nómina por horas, ventas, gastos ni usuarios.
-- ============================================================
create table if not exists public.nomina_config (
  negocio_id     uuid primary key references public.negocios(id) on delete cascade,
  valor_dia      bigint not null default 60000,
  actualizado_en timestamptz not null default now()
);
create table if not exists public.nomina_colaboradoras (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  nombre      text not null,
  activa      boolean not null default true,
  creado_en   timestamptz not null default now()
);
create table if not exists public.nomina_dias (
  id              uuid primary key default gen_random_uuid(),
  negocio_id      uuid not null references public.negocios(id) on delete cascade,
  colaboradora_id uuid not null references public.nomina_colaboradoras(id) on delete cascade,
  fecha           date not null,
  valor           bigint not null default 60000,
  nota            text not null default '',
  creado_en       timestamptz not null default now(),
  unique (colaboradora_id, fecha)
);
create table if not exists public.nomina_pagos_dias (
  id              uuid primary key default gen_random_uuid(),
  negocio_id      uuid not null references public.negocios(id) on delete cascade,
  colaboradora_id uuid not null references public.nomina_colaboradoras(id) on delete cascade,
  fecha           date not null default public.hoy_bogota(),
  monto           bigint not null default 0,
  hasta           date,
  nota            text not null default '',
  creado_en       timestamptz not null default now()
);
create index if not exists idx_nomina_colab_neg on public.nomina_colaboradoras(negocio_id);
create index if not exists idx_nomina_dias_neg on public.nomina_dias(negocio_id, fecha);
create index if not exists idx_nomina_pagos_dias_neg on public.nomina_pagos_dias(negocio_id);

alter table public.nomina_config enable row level security;
alter table public.nomina_colaboradoras enable row level security;
alter table public.nomina_dias enable row level security;
alter table public.nomina_pagos_dias enable row level security;

drop policy if exists nomina_config_admin on public.nomina_config;
create policy nomina_config_admin on public.nomina_config for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
drop policy if exists nomina_colaboradoras_admin on public.nomina_colaboradoras;
create policy nomina_colaboradoras_admin on public.nomina_colaboradoras for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
drop policy if exists nomina_dias_admin on public.nomina_dias;
create policy nomina_dias_admin on public.nomina_dias for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
drop policy if exists nomina_pagos_dias_admin on public.nomina_pagos_dias;
create policy nomina_pagos_dias_admin on public.nomina_pagos_dias for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));

grant select, insert, update, delete on public.nomina_config, public.nomina_colaboradoras, public.nomina_dias, public.nomina_pagos_dias to authenticated;
grant all on public.nomina_config, public.nomina_colaboradoras, public.nomina_dias, public.nomina_pagos_dias to service_role;

-- Que la API vea de inmediato las tablas nuevas
notify pgrst, 'reload schema';

-- Fase 7p: Descuentos de nómina por días (prendas, adelantos...) — solo administrador
-- Se restan de lo que se le debe a cada colaboradora. No crean gastos ni tocan ventas.
-- ============================================================
create table if not exists public.nomina_descuentos (
  id              uuid primary key default gen_random_uuid(),
  negocio_id      uuid not null references public.negocios(id) on delete cascade,
  colaboradora_id uuid not null references public.nomina_colaboradoras(id) on delete cascade,
  fecha           date not null default public.hoy_bogota(),
  concepto        text not null default '',
  monto           bigint not null default 0,
  creado_en       timestamptz not null default now()
);
create index if not exists idx_nomina_descuentos_neg on public.nomina_descuentos(negocio_id);
alter table public.nomina_descuentos enable row level security;
drop policy if exists nomina_descuentos_admin on public.nomina_descuentos;
create policy nomina_descuentos_admin on public.nomina_descuentos for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
grant select, insert, update, delete on public.nomina_descuentos to authenticated;
grant all on public.nomina_descuentos to service_role;

-- Que la API vea de inmediato la tabla nueva
notify pgrst, 'reload schema';

-- Fase 7q: Meta de diciembre (Navidad) con 2 metas y link público SOLO con porcentajes.
-- ============================================================
create table if not exists public.metas_especiales (
  id          uuid primary key default gen_random_uuid(),
  negocio_id  uuid not null references public.negocios(id) on delete cascade,
  titulo      text not null default 'Meta de diciembre',
  desde       date not null,
  hasta       date not null,
  meta1       bigint not null default 0,
  premio1     text not null default 'Pago extra para el equipo',
  meta2       bigint not null default 0,
  premio2     text not null default 'Paseo a la finca',
  token       text unique,
  creado_en   timestamptz not null default now()
);
create index if not exists idx_metas_especiales_neg on public.metas_especiales(negocio_id, desde);
alter table public.metas_especiales enable row level security;
drop policy if exists metas_especiales_admin on public.metas_especiales;
create policy metas_especiales_admin on public.metas_especiales for all
  using (public.es_admin(negocio_id)) with check (public.es_admin(negocio_id));
grant select, insert, update, delete on public.metas_especiales to authenticated;
grant all on public.metas_especiales to service_role;

-- Link público para las colaboradoras: devuelve SOLO porcentajes (nunca valores en plata).
-- "Ventas" se cuenta igual que en el Panel: ventas del día + valor de los apartados creados en el periodo.
create or replace function public.meta_publica(p_token text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  m public.metas_especiales%rowtype;
  v bigint;
  a bigint;
  total numeric;
begin
  if p_token is null or length(p_token) < 20 then
    return null;
  end if;
  select * into m from public.metas_especiales where token = p_token;
  if not found then
    return null;
  end if;
  select coalesce(sum(monto), 0) into v from public.ventas
    where negocio_id = m.negocio_id and fecha between m.desde and m.hasta;
  select coalesce(sum(valor_total), 0) into a from public.apartados
    where negocio_id = m.negocio_id and tipo = 'apartado' and fecha between m.desde and m.hasta;
  total := v + a;
  return json_build_object(
    'titulo', m.titulo,
    'premio1', m.premio1,
    'premio2', m.premio2,
    'desde', m.desde,
    'hasta', m.hasta,
    'hoy', public.hoy_bogota(),
    'negocio', (select nombre from public.negocios where id = m.negocio_id),
    'pct1', case when m.meta1 > 0 then round(total * 100 / m.meta1, 1) else 0 end,
    'pct2', case when m.meta2 > 0 then round(total * 100 / m.meta2, 1) else 0 end
  );
end;
$$;
revoke all on function public.meta_publica(text) from public;
grant execute on function public.meta_publica(text) to anon, authenticated;

-- Que la API vea de inmediato lo nuevo
notify pgrst, 'reload schema';

-- Fase 7r: el link de la meta ya no consulta la base de datos desde el navegador.
-- Solo el servidor de la app (con la llave de servicio) puede llamar meta_publica.
-- REQUISITO: SUPABASE_SERVICE_ROLE_KEY configurada en Vercel (la misma que usa Ajustes > Usuarios).
-- ============================================================
revoke execute on function public.meta_publica(text) from public;
revoke execute on function public.meta_publica(text) from anon;
revoke execute on function public.meta_publica(text) from authenticated;
grant execute on function public.meta_publica(text) to service_role;

notify pgrst, 'reload schema';

-- Permisos para el rol de la app (la seguridad real la pone RLS)
-- ============================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated;

-- service_role (llave secreta): acceso total (necesario porque se desactivó "auto expose")
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- ============================================================
-- Fin del esquema. Almacén Diana G 🐝
-- ============================================================
