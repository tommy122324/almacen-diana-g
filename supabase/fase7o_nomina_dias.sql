-- Ejecutar COMPLETO en Supabase > SQL Editor. Solo agrega tablas nuevas; no toca datos existentes.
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
