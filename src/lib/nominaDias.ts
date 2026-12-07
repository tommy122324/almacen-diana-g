// ─── Nómina por días trabajados (Fase 7o) — solo administrador ───
// Módulo aparte: no toca la nómina por horas, ventas, gastos ni la cola offline.
import { createClient } from "@/lib/supabase/client";

export const VALOR_DIA_DEFECTO = 60000;

export interface Colaboradora {
  id: string;
  nombre: string;
  activa: boolean;
}
export interface DiaTrabajado {
  id: string;
  colaboradoraId: string;
  fecha: string;
  valor: number;
  nota: string;
}
export interface PagoDias {
  id: string;
  colaboradoraId: string;
  fecha: string;
  monto: number;
  hasta: string | null;
  nota: string;
}

export interface DescuentoNomina {
  id: string;
  colaboradoraId: string;
  fecha: string;
  concepto: string;
  monto: number;
}

type Row = Record<string, unknown>;
const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => String(v ?? "");
const db = () => createClient();

const mColab = (r: Row): Colaboradora => ({ id: s(r.id), nombre: s(r.nombre), activa: r.activa !== false });
const mDia = (r: Row): DiaTrabajado => ({ id: s(r.id), colaboradoraId: s(r.colaboradora_id), fecha: s(r.fecha), valor: n(r.valor), nota: s(r.nota) });
const mPago = (r: Row): PagoDias => ({
  id: s(r.id),
  colaboradoraId: s(r.colaboradora_id),
  fecha: s(r.fecha),
  monto: n(r.monto),
  hasta: r.hasta ? s(r.hasta) : null,
  nota: s(r.nota),
});

const mDesc = (r: Row): DescuentoNomina => ({ id: s(r.id), colaboradoraId: s(r.colaboradora_id), fecha: s(r.fecha), concepto: s(r.concepto), monto: n(r.monto) });

async function todas(pedir: (a: number, b: number) => PromiseLike<{ data: Row[] | null; error: unknown }>): Promise<Row[]> {
  const filas: Row[] = [];
  for (let i = 0; ; i++) {
    const { data, error } = await pedir(i * 1000, i * 1000 + 999);
    if (error) throw error;
    filas.push(...(data ?? []));
    if ((data ?? []).length < 1000) return filas;
  }
}

/* ---- Valor del día (regla general, se cambia en Ajustes) ---- */
export async function obtenerValorDia(negocioId: string): Promise<number> {
  const { data, error } = await db().from("nomina_config").select("valor_dia").eq("negocio_id", negocioId).maybeSingle();
  if (error) throw error;
  return data ? n(data.valor_dia) : VALOR_DIA_DEFECTO;
}
export async function guardarValorDia(negocioId: string, valor: number): Promise<void> {
  const { error } = await db()
    .from("nomina_config")
    .upsert({ negocio_id: negocioId, valor_dia: valor, actualizado_en: new Date().toISOString() }, { onConflict: "negocio_id" });
  if (error) throw error;
}

/* ---- Todo lo de la nómina por días de un negocio ---- */
export async function cargarNominaDias(negocioId: string) {
  const c = db();
  const [colabs, dias, pagos, valorDia] = await Promise.all([
    todas((a, b) => c.from("nomina_colaboradoras").select("*").eq("negocio_id", negocioId).order("creado_en").order("id").range(a, b)),
    todas((a, b) => c.from("nomina_dias").select("*").eq("negocio_id", negocioId).order("fecha").order("id").range(a, b)),
    todas((a, b) => c.from("nomina_pagos_dias").select("*").eq("negocio_id", negocioId).order("fecha").order("id").range(a, b)),
    obtenerValorDia(negocioId),
  ]);
  // Descuentos: tolerante a que la tabla aún no exista (lo demás sigue funcionando)
  let descuentos: DescuentoNomina[] = [];
  let descuentosOk = true;
  try {
    descuentos = (await todas((a, b) => c.from("nomina_descuentos").select("*").eq("negocio_id", negocioId).order("fecha").order("id").range(a, b))).map(mDesc);
  } catch {
    descuentosOk = false;
  }
  return { colaboradoras: colabs.map(mColab), dias: dias.map(mDia), pagos: pagos.map(mPago), valorDia, descuentos, descuentosOk };
}

/* ---- Colaboradoras ---- */
export async function crearColaboradora(negocioId: string, nombre: string): Promise<Colaboradora> {
  const { data, error } = await db().from("nomina_colaboradoras").insert({ negocio_id: negocioId, nombre }).select().single();
  if (error) throw error;
  return mColab(data);
}
export async function actualizarColaboradora(id: string, p: { nombre?: string; activa?: boolean }): Promise<void> {
  const { error } = await db().from("nomina_colaboradoras").update(p).eq("id", id);
  if (error) throw error;
}
export async function eliminarColaboradora(id: string): Promise<void> {
  const { error } = await db().from("nomina_colaboradoras").delete().eq("id", id);
  if (error) throw error;
}

/* ---- Días ---- */
export async function marcarDia(negocioId: string, colaboradoraId: string, fecha: string, valor: number): Promise<DiaTrabajado> {
  const { data, error } = await db()
    .from("nomina_dias")
    .insert({ negocio_id: negocioId, colaboradora_id: colaboradoraId, fecha, valor })
    .select()
    .single();
  if (error) throw error;
  return mDia(data);
}
export async function editarDia(id: string, valor: number, nota: string): Promise<void> {
  const { error } = await db().from("nomina_dias").update({ valor, nota }).eq("id", id);
  if (error) throw error;
}
export async function quitarDia(id: string): Promise<void> {
  const { error } = await db().from("nomina_dias").delete().eq("id", id);
  if (error) throw error;
}

/* ---- Pagos ---- */
export async function registrarPagoDias(p: { negocioId: string; colaboradoraId: string; fecha: string; monto: number; hasta: string | null; nota: string }): Promise<PagoDias> {
  const { data, error } = await db()
    .from("nomina_pagos_dias")
    .insert({ negocio_id: p.negocioId, colaboradora_id: p.colaboradoraId, fecha: p.fecha, monto: p.monto, hasta: p.hasta, nota: p.nota })
    .select()
    .single();
  if (error) throw error;
  return mPago(data);
}
export async function editarPagoDias(id: string, c: { fecha: string; monto: number; hasta: string | null; nota: string }): Promise<void> {
  const { error } = await db().from("nomina_pagos_dias").update(c).eq("id", id);
  if (error) throw error;
}
export async function eliminarPagoDias(id: string): Promise<void> {
  const { error } = await db().from("nomina_pagos_dias").delete().eq("id", id);
  if (error) throw error;
}

/* ---- Descuentos (prendas, adelantos...) ---- */
export async function registrarDescuento(p: { negocioId: string; colaboradoraId: string; fecha: string; concepto: string; monto: number }): Promise<DescuentoNomina> {
  const { data, error } = await db()
    .from("nomina_descuentos")
    .insert({ negocio_id: p.negocioId, colaboradora_id: p.colaboradoraId, fecha: p.fecha, concepto: p.concepto, monto: p.monto })
    .select()
    .single();
  if (error) throw error;
  return mDesc(data);
}
export async function editarDescuento(id: string, c: { fecha: string; concepto: string; monto: number }): Promise<void> {
  const { error } = await db().from("nomina_descuentos").update(c).eq("id", id);
  if (error) throw error;
}
export async function eliminarDescuento(id: string): Promise<void> {
  const { error } = await db().from("nomina_descuentos").delete().eq("id", id);
  if (error) throw error;
}

/* ---- Cuentas ---- */
export function cuentaColaboradora(id: string, dias: DiaTrabajado[], pagos: PagoDias[], descuentos: DescuentoNomina[] = []) {
  const misDias = dias.filter((d) => d.colaboradoraId === id);
  const misPagos = pagos.filter((p) => p.colaboradoraId === id);
  const misDesc = descuentos.filter((d) => d.colaboradoraId === id);
  const ganado = misDias.reduce((t, d) => t + d.valor, 0);
  const pagado = misPagos.reduce((t, p) => t + p.monto, 0);
  const descontado = misDesc.reduce((t, d) => t + d.monto, 0);
  const pagadoHasta = misPagos.reduce<string | null>((m, p) => (p.hasta && (!m || p.hasta > m) ? p.hasta : m), null);
  // saldo > 0: se le debe · saldo < 0: ella le debe al almacén (se cruza con los próximos días)
  return { dias: misDias, pagos: misPagos, descuentos: misDesc, ganado, pagado, descontado, saldo: ganado - pagado - descontado, pagadoHasta };
}
