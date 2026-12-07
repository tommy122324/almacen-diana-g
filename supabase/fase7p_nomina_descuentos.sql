-- Ejecutar COMPLETO en Supabase > SQL Editor. Solo agrega una tabla nueva; no toca datos existentes.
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
