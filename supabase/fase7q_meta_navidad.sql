-- Ejecutar COMPLETO en Supabase > SQL Editor. Solo agrega una tabla y una función nuevas; no toca datos existentes.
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
