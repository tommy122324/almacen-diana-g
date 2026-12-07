"use client";
// ─── Nómina por días trabajados: el admin chulea los días de cada colaboradora,
// el sistema suma lo ganado, resta lo pagado y dice cuánto se le debe. ───
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, UserPlus, Trash2, Pencil, Check, X, HandCoins, History, Settings, ShoppingBag } from "lucide-react";
import { useStore } from "@/lib/store";
import { hoyISO } from "@/lib/calc";
import { formatCOP, formatFechaCorta } from "@/lib/format";
import { avisar, avisarError, avisarFalta, confirmarEliminar } from "@/lib/alerta";
import { sonar } from "@/lib/sonidos";
import { celebrar } from "@/components/EscenasAbeja";
import { Card, Boton, Input, StatCard } from "@/components/ui";
import { MoneyInput } from "@/components/MoneyInput";
import {
  cargarNominaDias,
  crearColaboradora,
  actualizarColaboradora,
  eliminarColaboradora,
  marcarDia,
  editarDia,
  quitarDia,
  registrarPagoDias,
  eliminarPagoDias,
  editarPagoDias,
  registrarDescuento,
  eliminarDescuento,
  editarDescuento,
  cuentaColaboradora,
  obtenerValorDia,
  guardarValorDia,
  VALOR_DIA_DEFECTO,
  type Colaboradora,
  type DiaTrabajado,
  type PagoDias,
  type DescuentoNomina,
} from "@/lib/nominaDias";

const pad = (x: number) => String(x).padStart(2, "0");
const SEMANA = ["L", "M", "M", "J", "V", "S", "D"];
const nombreMes = (mes: string) => {
  const [y, m] = mes.split("-").map(Number);
  const t = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const moverMes = (mes: string, d: number) => {
  const [y, m] = mes.split("-").map(Number);
  const f = new Date(y, m - 1 + d, 1);
  return `${f.getFullYear()}-${pad(f.getMonth() + 1)}`;
};
function diasDelMes(mes: string) {
  const [y, m] = mes.split("-").map(Number);
  const total = new Date(y, m, 0).getDate();
  const vacios = (new Date(y, m - 1, 1).getDay() + 6) % 7; // semana empieza el lunes
  return { vacios, fechas: Array.from({ length: total }, (_, i) => `${mes}-${pad(i + 1)}`) };
}
const errorTexto = (e: unknown) => {
  const x = e as { code?: string; message?: string };
  return [x?.code, x?.message].filter(Boolean).join(" · ");
};

/** Concepto del gasto del día que deja cada pago de nómina. */
const conceptoNomina = (nombre: string) => `Nómina ${nombre}`;
/** "Nómina Sofía del 1 dic al 6 dic (nota)" */
function conceptoPago(nombre: string, desde: string | null, hasta: string | null, nota: string) {
  const rango = desde && hasta && desde !== hasta ? `del ${formatFechaCorta(desde)} al ${formatFechaCorta(hasta)}` : hasta ? `del ${formatFechaCorta(hasta)}` : "";
  return `${conceptoNomina(nombre)} ${rango}${nota.trim() ? ` (${nota.trim()})` : ""}`.replace(/\s+/g, " ").trim();
}
/** Primer día trabajado que cubre un pago "hasta tal día" (después del pago anterior). */
function desdePago(dias: DiaTrabajado[], pagos: PagoDias[], hasta: string | null, excluir?: string) {
  if (!hasta) return null;
  const previo = pagos
    .filter((p) => p.id !== excluir && p.hasta && p.hasta < hasta)
    .reduce<string | null>((m, p) => (!m || (p.hasta as string) > m ? (p.hasta as string) : m), null);
  return dias.filter((d) => d.fecha <= hasta && (!previo || d.fecha > previo)).map((d) => d.fecha).sort()[0] ?? null;
}
/** Gasto del Registro del día que dejó un pago de nómina (si está cargado). */
function gastoDePago(negocioId: string, nombre: string, p: { fecha: string; monto: number }) {
  return useStore
    .getState()
    .gastos.find((g) => g.negocioId === negocioId && g.fecha === p.fecha && g.monto === p.monto && g.concepto.startsWith(conceptoNomina(nombre)));
}

interface Datos {
  colaboradoras: Colaboradora[];
  dias: DiaTrabajado[];
  pagos: PagoDias[];
  valorDia: number;
  descuentos: DescuentoNomina[];
  descuentosOk: boolean;
}

export function NominaDias() {
  const negocioId = useStore((s) => s.negocioActivoId);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [mes, setMes] = useState(() => hoyISO().slice(0, 7));
  const [nuevo, setNuevo] = useState("");
  const hoy = hoyISO();

  const cargar = useCallback(async () => {
    if (!negocioId) return;
    try {
      setDatos(await cargarNominaDias(negocioId));
      setError("");
    } catch (e) {
      setError(errorTexto(e) || "Error desconocido");
    }
  }, [negocioId]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  const resumen = useMemo(() => {
    if (!datos) return { debe: 0, diasMes: 0, pagadoMes: 0 };
    let debe = 0;
    for (const c of datos.colaboradoras) debe += Math.max(0, cuentaColaboradora(c.id, datos.dias, datos.pagos, datos.descuentos).saldo);
    return {
      debe,
      diasMes: datos.dias.filter((d) => d.fecha.startsWith(mes)).length,
      pagadoMes: datos.pagos.filter((p) => p.fecha.startsWith(mes)).reduce((t, p) => t + p.monto, 0),
    };
  }, [datos, mes]);

  if (error) {
    return (
      <Card>
        <p className="font-semibold text-rose-600">No se pudo cargar la nómina por días.</p>
        <p className="mt-1 text-sm text-stone-500">
          Si es la primera vez, ejecuta en Supabase (SQL Editor) el archivo <b>supabase/fase7o_nomina_dias.sql</b> y recarga.
        </p>
        <p className="mt-2 text-xs text-stone-400">Detalle: {error}</p>
      </Card>
    );
  }
  if (!datos) {
    return (
      <Card>
        <div className="h-24 animate-pulse rounded-xl bg-amber-50" />
      </Card>
    );
  }

  const set = (f: (d: Datos) => Datos) => setDatos((d) => (d ? f(d) : d));

  async function agregar() {
    const nombre = nuevo.trim();
    if (!nombre) return avisarFalta("Escribe el nombre de la colaboradora");
    if (!negocioId) return;
    try {
      const c = await crearColaboradora(negocioId, nombre);
      set((d) => ({ ...d, colaboradoras: [...d.colaboradoras, c] }));
      setNuevo("");
      avisar(`${nombre} agregada`);
    } catch (e) {
      avisarError(`No se pudo agregar (${errorTexto(e)})`);
    }
  }

  const visibles = datos.colaboradoras.filter((c) => c.activa);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Se debe en total" value={resumen.debe} tone={resumen.debe > 0 ? "red" : "green"} hint={resumen.debe > 0 ? "Suma de lo pendiente" : "Todas al día ✓"} />
        <StatCard label={`Días trabajados · ${nombreMes(mes)}`} value={resumen.diasMes} esConteo hint="Entre todas las colaboradoras" />
        <StatCard label="Pagado en el mes" value={resumen.pagadoMes} tone="green" />
      </div>

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button onClick={() => { setMes(moverMes(mes, -1)); sonar("pop"); }} className="rounded-xl p-2 text-stone-500 transition hover:bg-amber-50 hover:text-amber-700 active:scale-90">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span key={mes} className="cb-aparecer min-w-40 text-center text-lg font-bold text-stone-800">{nombreMes(mes)}</span>
          <button onClick={() => { setMes(moverMes(mes, 1)); sonar("pop"); }} className="rounded-xl p-2 text-stone-500 transition hover:bg-amber-50 hover:text-amber-700 active:scale-90">
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
        <div className="flex items-center gap-2 text-sm text-stone-500">
          Valor del día: <b className="text-stone-800">{formatCOP(datos.valorDia)}</b>
          <Link href="/ajustes" className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50">
            <Settings className="h-3.5 w-3.5" /> Cambiar
          </Link>
        </div>
      </Card>

      <div className="cb-lista space-y-4">
        {visibles.map((c) => (
          <TarjetaColaboradora
            key={c.id}
            colab={c}
            datos={datos}
            mes={mes}
            hoy={hoy}
            negocioId={negocioId ?? ""}
            set={set}
          />
        ))}
      </div>

      <Card>
        <div className="mb-2 flex items-center gap-2 font-semibold text-stone-800">
          <UserPlus className="h-5 w-5 text-amber-600" /> Agregar colaboradora
        </div>
        <div className="flex gap-2">
          <Input value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && agregar()} placeholder="Nombre (ej: Marcela)" />
          <Boton onClick={agregar}>Agregar</Boton>
        </div>
        {visibles.length === 0 && <p className="mt-2 text-xs text-stone-400">Agrega a las colaboradoras y luego chulea los días que vinieron a trabajar.</p>}
      </Card>
    </div>
  );
}

/* ---------------- Tarjeta de cada colaboradora ---------------- */
function TarjetaColaboradora({
  colab,
  datos,
  mes,
  hoy,
  negocioId,
  set,
}: {
  colab: Colaboradora;
  datos: Datos;
  mes: string;
  hoy: string;
  negocioId: string;
  set: (f: (d: Datos) => Datos) => void;
}) {
  const cuenta = cuentaColaboradora(colab.id, datos.dias, datos.pagos, datos.descuentos);
  const porFecha = useMemo(() => new Map(cuenta.dias.map((d) => [d.fecha, d])), [cuenta.dias]);
  const { vacios, fechas } = diasDelMes(mes);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [recien, setRecien] = useState<string | null>(null);
  const [editando, setEditando] = useState<DiaTrabajado | null>(null);
  const [eValor, setEValor] = useState(0);
  const [eNota, setENota] = useState("");
  const [pagando, setPagando] = useState(false);
  const [verPagos, setVerPagos] = useState(false);
  const [descontando, setDescontando] = useState(false);
  const [verDesc, setVerDesc] = useState(false);
  const [renombrando, setRenombrando] = useState(false);
  const [nombre, setNombre] = useState(colab.nombre);

  const delMes = cuenta.dias.filter((d) => d.fecha.startsWith(mes));
  const ganadoMes = delMes.reduce((t, d) => t + d.valor, 0);
  const sinPagar = cuenta.dias.filter((d) => !cuenta.pagadoHasta || d.fecha > cuenta.pagadoHasta);

  async function tocarDia(fecha: string) {
    if (ocupado) return;
    const d = porFecha.get(fecha);
    if (d) {
      setEditando(d);
      setEValor(d.valor);
      setENota(d.nota);
      sonar("pop");
      return;
    }
    setOcupado(fecha);
    try {
      const nuevo = await marcarDia(negocioId, colab.id, fecha, datos.valorDia);
      set((x) => ({ ...x, dias: [...x.dias, nuevo] }));
      setRecien(fecha);
      sonar("ok");
    } catch (e) {
      avisarError(`No se pudo marcar el día (${errorTexto(e)})`);
    } finally {
      setOcupado(null);
    }
  }

  async function guardarDia() {
    if (!editando) return;
    try {
      await editarDia(editando.id, eValor, eNota.trim());
      set((x) => ({ ...x, dias: x.dias.map((d) => (d.id === editando.id ? { ...d, valor: eValor, nota: eNota.trim() } : d)) }));
      setEditando(null);
      avisar("Día actualizado");
    } catch (e) {
      avisarError(`No se pudo guardar (${errorTexto(e)})`);
    }
  }
  async function borrarDia() {
    if (!editando) return;
    try {
      await quitarDia(editando.id);
      set((x) => ({ ...x, dias: x.dias.filter((d) => d.id !== editando.id) }));
      setEditando(null);
      sonar("whoosh");
    } catch (e) {
      avisarError(`No se pudo quitar (${errorTexto(e)})`);
    }
  }

  async function renombrar() {
    const n = nombre.trim();
    if (!n) return avisarFalta("Escribe el nombre");
    try {
      await actualizarColaboradora(colab.id, { nombre: n });
      set((x) => ({ ...x, colaboradoras: x.colaboradoras.map((c) => (c.id === colab.id ? { ...c, nombre: n } : c)) }));
      setRenombrando(false);
      avisar();
    } catch (e) {
      avisarError(`No se pudo guardar (${errorTexto(e)})`);
    }
  }
  async function eliminar() {
    if (!(await confirmarEliminar(`Se borran ${colab.nombre}, sus días y sus pagos de esta nómina. No se puede deshacer.`))) return;
    try {
      await eliminarColaboradora(colab.id);
      set((x) => ({
        ...x,
        colaboradoras: x.colaboradoras.filter((c) => c.id !== colab.id),
        dias: x.dias.filter((d) => d.colaboradoraId !== colab.id),
        pagos: x.pagos.filter((p) => p.colaboradoraId !== colab.id),
      }));
      avisar("Eliminada");
    } catch (e) {
      avisarError(`No se pudo eliminar (${errorTexto(e)})`);
    }
  }

  const estado =
    cuenta.saldo > 0
      ? { txt: `Le debes ${formatCOP(cuenta.saldo)}`, cls: "bg-rose-50 text-rose-700 ring-rose-200" }
      : cuenta.saldo < 0
        ? { txt: `Ella debe ${formatCOP(-cuenta.saldo)}`, cls: "bg-amber-50 text-amber-800 ring-amber-300" }
        : { txt: "Al día ✓", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" };

  return (
    <Card>
      {/* Encabezado */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-lg font-black text-white shadow-md shadow-orange-500/25">
          {colab.nombre.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          {renombrando ? (
            <div className="flex gap-1">
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && renombrar()} autoFocus />
              <Boton onClick={renombrar}><Check className="h-4 w-4" /></Boton>
              <Boton variant="ghost" onClick={() => { setNombre(colab.nombre); setRenombrando(false); }}><X className="h-4 w-4" /></Boton>
            </div>
          ) : (
            <div className="truncate text-lg font-bold text-stone-800">{colab.nombre}</div>
          )}
          <div className="text-xs text-stone-500">
            {cuenta.pagadoHasta ? <>Pagado hasta el <b>{formatFechaCorta(cuenta.pagadoHasta)}</b></> : "Aún sin pagos"}
            {sinPagar.length > 0 && <> · {sinPagar.length} {sinPagar.length === 1 ? "día" : "días"} sin pagar</>}
          </div>
        </div>
        <span key={estado.txt} className={`cb-pop rounded-full px-3 py-1 text-sm font-bold ring-1 ring-inset ${estado.cls}`}>{estado.txt}</span>
        {!renombrando && (
          <div className="flex">
            <button onClick={() => setRenombrando(true)} className="rounded-lg p-2 text-stone-300 hover:bg-amber-50 hover:text-amber-600"><Pencil className="h-4 w-4" /></button>
            <button onClick={eliminar} className="rounded-lg p-2 text-stone-300 hover:bg-rose-50 hover:text-rose-500"><Trash2 className="h-4 w-4" /></button>
          </div>
        )}
      </div>

      {/* Calendario del mes */}
      <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
        {SEMANA.map((d, i) => (
          <div key={i} className="text-[11px] font-semibold uppercase text-stone-400">{d}</div>
        ))}
        {Array.from({ length: vacios }, (_, i) => <div key={`v${i}`} />)}
        {fechas.map((f) => {
          const d = porFecha.get(f);
          const pagado = !!d && !!cuenta.pagadoHasta && f <= cuenta.pagadoHasta;
          const futuro = f > hoy;
          const especial = !!d && d.valor !== datos.valorDia;
          const sel = editando?.fecha === f;
          return (
            <button
              key={f}
              disabled={futuro || ocupado === f}
              onClick={() => tocarDia(f)}
              title={d ? `${formatCOP(d.valor)}${d.nota ? ` · ${d.nota}` : ""}${pagado ? " · pagado" : ""}` : futuro ? "" : "Marcar como trabajado"}
              className={`nd-dia relative flex h-10 items-center justify-center rounded-xl text-sm font-semibold sm:h-11 ${
                d
                  ? pagado
                    ? "bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-sm shadow-emerald-500/30"
                    : "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shadow-orange-500/30"
                  : futuro
                    ? "text-stone-300"
                    : "bg-stone-50 text-stone-600 hover:bg-amber-50 hover:text-amber-800"
              } ${recien === f ? "nd-marcado" : ""} ${sel ? "ring-2 ring-stone-800 ring-offset-2" : ""} ${f === hoy && !d ? "ring-2 ring-amber-300" : ""} ${ocupado === f ? "animate-pulse" : ""}`}
            >
              {Number(f.slice(8))}
              {d && <Check className="absolute right-0.5 top-0.5 h-3 w-3 opacity-80" />}
              {especial && <span className="absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-white" />}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-400">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-orange-400" /> Trabajó (por pagar)</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-emerald-400" /> Trabajó (pagado)</span>
        <span>• = valor distinto · toca un día marcado para editarlo</span>
      </div>

      {/* Editor de un día */}
      {editando && (
        <div className="cb-aparecer mt-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
          <div className="mb-2 text-sm font-semibold text-stone-700">Día {formatFechaCorta(editando.fecha)}</div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <MoneyInput value={eValor} onChange={setEValor} className="sm:w-44" onEnter={guardarDia} />
            <Input value={eNota} onChange={(e) => setENota(e.target.value)} placeholder="Nota (ej: domingo, horas extra)" />
            <div className="flex gap-1">
              <Boton onClick={guardarDia}><Check className="h-4 w-4" /> Guardar</Boton>
              <Boton variant="danger" onClick={borrarDia}>Quitar día</Boton>
              <Boton variant="ghost" onClick={() => setEditando(null)}><X className="h-4 w-4" /></Boton>
            </div>
          </div>
        </div>
      )}

      {/* Cuentas */}
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
        <Dato label={`Este mes (${delMes.length} ${delMes.length === 1 ? "día" : "días"})`} valor={formatCOP(ganadoMes)} />
        <Dato label={`Ganado total (${cuenta.dias.length} días)`} valor={formatCOP(cuenta.ganado)} />
        <Dato label="Pagado total" valor={formatCOP(cuenta.pagado)} cls="text-emerald-600" />
        <Dato label={`Descuentos (${cuenta.descuentos.length})`} valor={cuenta.descontado ? `- ${formatCOP(cuenta.descontado)}` : formatCOP(0)} cls="text-amber-700" />
        <Dato
          label={cuenta.saldo < 0 ? "Saldo (ella debe)" : "Saldo"}
          valor={cuenta.saldo < 0 ? `- ${formatCOP(-cuenta.saldo)}` : formatCOP(cuenta.saldo)}
          cls={cuenta.saldo > 0 ? "text-rose-600" : cuenta.saldo < 0 ? "text-amber-700" : "text-emerald-600"}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Boton onClick={() => { setPagando((v) => !v); sonar("pop"); }}>
          <HandCoins className="h-4 w-4" /> Registrar pago
        </Boton>
        <Boton variant="outline" onClick={() => { setDescontando((v) => !v); sonar("pop"); }}>
          <ShoppingBag className="h-4 w-4" /> Descuento
        </Boton>
        {cuenta.pagos.length > 0 && (
          <Boton variant="outline" onClick={() => setVerPagos((v) => !v)}>
            <History className="h-4 w-4" /> Pagos ({cuenta.pagos.length})
          </Boton>
        )}
        {cuenta.descuentos.length > 0 && (
          <Boton variant="outline" onClick={() => setVerDesc((v) => !v)}>
            <History className="h-4 w-4" /> Descuentos ({cuenta.descuentos.length})
          </Boton>
        )}
      </div>

      {descontando &&
        (datos.descuentosOk ? (
          <FormDescuento
            colab={colab}
            hoy={hoy}
            negocioId={negocioId}
            saldo={cuenta.saldo}
            onListo={(d) => {
              set((x) => ({ ...x, descuentos: [...x.descuentos, d] }));
              setDescontando(false);
              const saldo = cuenta.saldo - d.monto;
              sonar("moneda");
              avisar(saldo >= 0 ? `Descontado · ahora se le debe ${formatCOP(saldo)}` : `Descontado · ella queda debiendo ${formatCOP(-saldo)}`);
            }}
            onCancelar={() => setDescontando(false)}
          />
        ) : (
          <p className="cb-aparecer mt-3 rounded-2xl bg-amber-50 p-3 text-xs text-amber-800">
            Para usar descuentos, ejecuta una vez en Supabase (SQL Editor) el archivo <b>supabase/fase7p_nomina_descuentos.sql</b> y recarga.
          </p>
        ))}

      {verDesc && cuenta.descuentos.length > 0 && (
        <div className="cb-aparecer cb-lista mt-3 space-y-1 rounded-2xl border border-amber-100 p-2">
          {[...cuenta.descuentos].reverse().map((d) => (
            <FilaDescuento
              key={d.id}
              d={d}
              hoy={hoy}
              onCambio={(n) => set((x) => ({ ...x, descuentos: x.descuentos.map((y) => (y.id === n.id ? n : y)) }))}
              onBorrado={() => set((x) => ({ ...x, descuentos: x.descuentos.filter((y) => y.id !== d.id) }))}
            />
          ))}
        </div>
      )}

      {pagando && (
        <FormPago
          colab={colab}
          cuenta={cuenta}
          hoy={hoy}
          negocioId={negocioId}
          onListo={(p) => {
            set((x) => ({ ...x, pagos: [...x.pagos, p] }));
            setPagando(false);
            const saldo = cuenta.saldo - p.monto;
            sonar("moneda");
            if (saldo <= 0) {
              celebrar({
                tipo: "pagado",
                emoji: "💸",
                titulo: `¡${colab.nombre} quedó al día!`,
                mensaje: p.hasta ? `Pagado hasta el ${formatFechaCorta(p.hasta)}` : `Pago de ${formatCOP(p.monto)}`,
              });
            } else avisar(`Pago registrado · aún se le debe ${formatCOP(saldo)}`);
          }}
          onCancelar={() => setPagando(false)}
        />
      )}

      {verPagos && cuenta.pagos.length > 0 && (
        <div className="cb-aparecer cb-lista mt-3 space-y-1 rounded-2xl border border-stone-100 p-2">
          {[...cuenta.pagos].reverse().map((p) => (
            <FilaPago
              key={p.id}
              p={p}
              colab={colab}
              datos={datos}
              hoy={hoy}
              negocioId={negocioId}
              onCambio={(n) => set((x) => ({ ...x, pagos: x.pagos.map((y) => (y.id === n.id ? n : y)) }))}
              onBorrado={() => set((x) => ({ ...x, pagos: x.pagos.filter((y) => y.id !== p.id) }))}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

/* ---------------- Pago editable (también actualiza su gasto del día) ---------------- */
function FilaPago({
  p,
  colab,
  datos,
  hoy,
  negocioId,
  onCambio,
  onBorrado,
}: {
  p: PagoDias;
  colab: Colaboradora;
  datos: Datos;
  hoy: string;
  negocioId: string;
  onCambio: (p: PagoDias) => void;
  onBorrado: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [fecha, setFecha] = useState(p.fecha);
  const [hasta, setHasta] = useState(p.hasta ?? "");
  const [monto, setMonto] = useState(p.monto);
  const [nota, setNota] = useState(p.nota);
  const [guardando, setGuardando] = useState(false);

  function abrir() {
    setFecha(p.fecha);
    setHasta(p.hasta ?? "");
    setMonto(p.monto);
    setNota(p.nota);
    setEditando(true);
    sonar("pop");
  }

  async function guardar() {
    if (monto <= 0) return avisarFalta("Escribe el valor del pago");
    if (!fecha) return avisarFalta("Escribe la fecha del pago");
    setGuardando(true);
    const nuevo: PagoDias = { ...p, fecha, monto, hasta: hasta || null, nota: nota.trim() };
    try {
      const gasto = gastoDePago(negocioId, colab.nombre, p);
      await editarPagoDias(p.id, { fecha: nuevo.fecha, monto: nuevo.monto, hasta: nuevo.hasta, nota: nuevo.nota });
      onCambio(nuevo);
      setEditando(false);
      if (gasto) {
        // El gasto del Registro del día queda igual al pago editado
        const misDias = datos.dias.filter((d) => d.colaboradoraId === colab.id);
        const misPagos = datos.pagos.filter((x) => x.colaboradoraId === colab.id);
        const concepto = conceptoPago(colab.nombre, desdePago(misDias, misPagos, nuevo.hasta, p.id), nuevo.hasta, nuevo.nota);
        const st = useStore.getState();
        try {
          if (gasto.fecha === nuevo.fecha) await st.editarGasto(gasto.id, concepto, nuevo.monto);
          else {
            await st.eliminarGasto(gasto.id);
            await st.agregarGasto(nuevo.fecha, concepto, nuevo.monto);
          }
          avisar("Pago y gasto del día actualizados");
        } catch {
          avisarError("El pago se actualizó, pero no su gasto del día. Revísalo en Registro del día.");
        }
      } else avisar("Pago actualizado");
    } catch (e) {
      avisarError(`No se pudo guardar (${errorTexto(e)})`);
    } finally {
      setGuardando(false);
    }
  }

  async function borrar() {
    const st = useStore.getState();
    const gasto = gastoDePago(negocioId, colab.nombre, p);
    const txt = gasto
      ? `Se borra este pago (vuelve a quedar como deuda) y también su gasto del ${formatFechaCorta(p.fecha)} en el Registro del día.`
      : "Se borra este pago y vuelve a quedar como deuda.";
    if (!(await confirmarEliminar(txt))) return;
    try {
      await eliminarPagoDias(p.id);
      if (gasto) await st.eliminarGasto(gasto.id).catch(() => avisarError("No se pudo borrar el gasto del día; bórralo a mano."));
      onBorrado();
      avisar("Pago eliminado");
    } catch (e) {
      avisarError(`No se pudo eliminar (${errorTexto(e)})`);
    }
  }

  if (editando) {
    return (
      <div className="cb-aparecer space-y-2 rounded-xl bg-emerald-50 p-2">
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-xs text-stone-500">
            Fecha del pago
            <Input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} />
          </label>
          <label className="text-xs text-stone-500">
            Pagado hasta el día
            <Input type="date" value={hasta} max={hoy} onChange={(e) => setHasta(e.target.value)} />
          </label>
          <label className="text-xs text-stone-500">
            Valor
            <MoneyInput value={monto} onChange={setMonto} onEnter={guardar} />
          </label>
        </div>
        <Input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota (ej: quincena)" />
        <div className="flex justify-end gap-1">
          <Boton onClick={guardar} disabled={guardando}><Check className="h-4 w-4" /> Guardar</Boton>
          <Boton variant="ghost" onClick={() => setEditando(false)}><X className="h-4 w-4" /></Boton>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-stone-50">
      <span className="text-stone-500">{formatFechaCorta(p.fecha)}</span>
      <span className="min-w-0 flex-1 truncate text-xs text-stone-400">
        {p.hasta ? `hasta el ${formatFechaCorta(p.hasta)}` : ""}
        {p.nota ? ` · ${p.nota}` : ""}
      </span>
      <span className="font-semibold tabular-nums text-emerald-700">{formatCOP(p.monto)}</span>
      <button onClick={abrir} className="text-stone-300 hover:text-amber-600" title="Editar"><Pencil className="h-4 w-4" /></button>
      <button onClick={borrar} className="text-stone-300 hover:text-rose-500" title="Eliminar"><Trash2 className="h-4 w-4" /></button>
    </div>
  );
}

/* ---------------- Descuento editable ---------------- */
function FilaDescuento({
  d,
  hoy,
  onCambio,
  onBorrado,
}: {
  d: DescuentoNomina;
  hoy: string;
  onCambio: (d: DescuentoNomina) => void;
  onBorrado: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [fecha, setFecha] = useState(d.fecha);
  const [concepto, setConcepto] = useState(d.concepto);
  const [monto, setMonto] = useState(d.monto);

  function abrir() {
    setFecha(d.fecha);
    setConcepto(d.concepto);
    setMonto(d.monto);
    setEditando(true);
    sonar("pop");
  }
  async function guardar() {
    if (!concepto.trim()) return avisarFalta("Escribe qué se le descuenta");
    if (monto <= 0) return avisarFalta("Escribe el valor del descuento");
    const nuevo = { ...d, fecha, concepto: concepto.trim(), monto };
    try {
      await editarDescuento(d.id, { fecha: nuevo.fecha, concepto: nuevo.concepto, monto: nuevo.monto });
      onCambio(nuevo);
      setEditando(false);
      avisar("Descuento actualizado");
    } catch (e) {
      avisarError(`No se pudo guardar (${errorTexto(e)})`);
    }
  }
  async function borrar() {
    if (!(await confirmarEliminar("Se borra este descuento y se vuelve a sumar a lo que se le debe."))) return;
    try {
      await eliminarDescuento(d.id);
      onBorrado();
      avisar("Descuento eliminado");
    } catch (e) {
      avisarError(`No se pudo eliminar (${errorTexto(e)})`);
    }
  }

  if (editando) {
    return (
      <div className="cb-aparecer space-y-2 rounded-xl bg-amber-50 p-2">
        <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto]">
          <Input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} />
          <Input value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="¿Qué se llevó?" />
          <MoneyInput value={monto} onChange={setMonto} onEnter={guardar} className="sm:w-40" />
        </div>
        <div className="flex justify-end gap-1">
          <Boton onClick={guardar}><Check className="h-4 w-4" /> Guardar</Boton>
          <Boton variant="ghost" onClick={() => setEditando(false)}><X className="h-4 w-4" /></Boton>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-amber-50/50">
      <span className="text-stone-500">{formatFechaCorta(d.fecha)}</span>
      <span className="min-w-0 flex-1 truncate text-stone-700">{d.concepto || "Descuento"}</span>
      <span className="font-semibold tabular-nums text-amber-700">- {formatCOP(d.monto)}</span>
      <button onClick={abrir} className="text-stone-300 hover:text-amber-600" title="Editar"><Pencil className="h-4 w-4" /></button>
      <button onClick={borrar} className="text-stone-300 hover:text-rose-500" title="Eliminar"><Trash2 className="h-4 w-4" /></button>
    </div>
  );
}

function Dato({ label, valor, cls = "text-stone-800" }: { label: string; valor: string; cls?: string }) {
  return (
    <div className="rounded-xl bg-stone-50 px-3 py-2">
      <div className="text-[11px] text-stone-400">{label}</div>
      <div className={`font-bold tabular-nums ${cls}`}>{valor}</div>
    </div>
  );
}

/* ---------------- Registrar pago "hasta tal día" ---------------- */
function FormPago({
  colab,
  cuenta,
  hoy,
  negocioId,
  onListo,
  onCancelar,
}: {
  colab: Colaboradora;
  cuenta: ReturnType<typeof cuentaColaboradora>;
  hoy: string;
  negocioId: string;
  onListo: (p: PagoDias) => void;
  onCancelar: () => void;
}) {
  // Por defecto: hasta el último día trabajado (sin pasar de hoy)
  const ultimo = cuenta.dias.filter((d) => d.fecha <= hoy).map((d) => d.fecha).sort().pop() ?? hoy;
  const calcular = (h: string) => Math.max(0, cuenta.dias.filter((d) => d.fecha <= h).reduce((t, d) => t + d.valor, 0) - cuenta.pagado - cuenta.descontado);
  const [hasta, setHasta] = useState(ultimo);
  const [monto, setMonto] = useState(() => calcular(ultimo));
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [comoGasto, setComoGasto] = useState(true);
  const agregarGasto = useStore((s) => s.agregarGasto);
  const pendientes = cuenta.dias.filter((d) => d.fecha <= hasta && (!cuenta.pagadoHasta || d.fecha > cuenta.pagadoHasta));
  const diasHasta = pendientes.length;
  const desde = pendientes.map((d) => d.fecha).sort()[0] ?? null;
  const concepto = conceptoPago(colab.nombre, desde, hasta, nota);

  async function pagar() {
    if (monto <= 0) return avisarFalta("Escribe el valor del pago");
    setGuardando(true);
    try {
      const p = await registrarPagoDias({ negocioId, colaboradoraId: colab.id, fecha: hoy, monto, hasta: hasta || null, nota: nota.trim() });
      if (comoGasto) {
        try {
          await agregarGasto(hoy, concepto, monto);
        } catch {
          avisarError("El pago quedó guardado, pero no se pudo crear el gasto del día. Agrégalo a mano en Registro del día.");
        }
      }
      onListo(p);
    } catch (e) {
      avisarError(`No se pudo registrar el pago (${errorTexto(e)})`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="cb-aparecer mt-3 space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3">
      <div className="text-sm font-semibold text-emerald-800">Pago a {colab.nombre}</div>
      <div className="grid gap-2 sm:grid-cols-[auto_1fr_1fr]">
        <label className="text-xs text-stone-500">
          Pagado hasta el día
          <Input
            type="date"
            value={hasta}
            max={hoy}
            onChange={(e) => {
              setHasta(e.target.value);
              setMonto(calcular(e.target.value));
            }}
          />
        </label>
        <label className="text-xs text-stone-500">
          Valor pagado
          <MoneyInput value={monto} onChange={setMonto} onEnter={pagar} />
        </label>
        <label className="text-xs text-stone-500">
          Nota (opcional)
          <Input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej: quincena, efectivo" />
        </label>
      </div>
      <p className="text-xs text-stone-500">
        {diasHasta > 0 ? `${diasHasta} ${diasHasta === 1 ? "día" : "días"} por pagar hasta esa fecha. ` : ""}
        El valor se calcula solo; puedes cambiarlo si le pagas otra cantidad.
      </p>
      <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-white/70 p-2 text-xs text-stone-600">
        <input type="checkbox" checked={comoGasto} onChange={(e) => setComoGasto(e.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-500" />
        <span>
          Registrar también como <b>gasto de hoy</b> en el Registro del día:
          <span className="mt-0.5 block font-medium text-stone-800">“{concepto}” · {formatCOP(monto)}</span>
        </span>
      </label>
      <div className="flex gap-2">
        <Boton onClick={pagar} disabled={guardando}>
          <HandCoins className="h-4 w-4" /> {guardando ? "Guardando…" : "Registrar pago"}
        </Boton>
        <Boton variant="ghost" onClick={onCancelar}>Cancelar</Boton>
      </div>
    </div>
  );
}

/* ---------------- Descuento (prenda, adelanto...) — solo en nómina ---------------- */
function FormDescuento({
  colab,
  hoy,
  negocioId,
  saldo,
  onListo,
  onCancelar,
}: {
  colab: Colaboradora;
  hoy: string;
  negocioId: string;
  saldo: number;
  onListo: (d: DescuentoNomina) => void;
  onCancelar: () => void;
}) {
  const [fecha, setFecha] = useState(hoy);
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const queda = saldo - monto;

  async function guardar() {
    if (!concepto.trim()) return avisarFalta("Escribe qué se le descuenta (ej: blusa negra)");
    if (monto <= 0) return avisarFalta("Escribe el valor del descuento");
    setGuardando(true);
    try {
      onListo(await registrarDescuento({ negocioId, colaboradoraId: colab.id, fecha, concepto: concepto.trim(), monto }));
    } catch (e) {
      avisarError(`No se pudo guardar (${errorTexto(e)})`);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="cb-aparecer mt-3 space-y-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
      <div className="text-sm font-semibold text-amber-800">Descuento a {colab.nombre}</div>
      <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto]">
        <label className="text-xs text-stone-500">
          Fecha
          <Input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} />
        </label>
        <label className="text-xs text-stone-500">
          ¿Qué se lleva o se le descuenta?
          <Input value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="Ej: blusa negra, adelanto" autoFocus />
        </label>
        <label className="text-xs text-stone-500">
          Valor
          <MoneyInput value={monto} onChange={setMonto} onEnter={guardar} className="sm:w-40" />
        </label>
      </div>
      {monto > 0 && (
        <p className={`text-xs font-medium ${queda >= 0 ? "text-stone-600" : "text-amber-800"}`}>
          {queda >= 0 ? `Después del descuento se le debe ${formatCOP(queda)}.` : `Queda debiendo ${formatCOP(-queda)}: se cruza solo con los próximos días que trabaje.`}
        </p>
      )}
      <p className="text-xs text-stone-500">Solo se resta en la nómina: no crea gastos ni toca las ventas.</p>
      <div className="flex gap-2">
        <Boton onClick={guardar} disabled={guardando}>
          <ShoppingBag className="h-4 w-4" /> {guardando ? "Guardando…" : "Descontar"}
        </Boton>
        <Boton variant="ghost" onClick={onCancelar}>Cancelar</Boton>
      </div>
    </div>
  );
}

/* ---------------- Ajustes: valor general del día ---------------- */
export function ValorDiaNomina() {
  const negocioId = useStore((s) => s.negocioActivoId);
  const [valor, setValor] = useState(VALOR_DIA_DEFECTO);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!negocioId) return;
    obtenerValorDia(negocioId)
      .then((v) => {
        setValor(v);
        setError("");
      })
      .catch((e) => setError(errorTexto(e)))
      .finally(() => setListo(true));
  }, [negocioId]);

  async function guardar() {
    if (!negocioId) return;
    if (valor <= 0) return avisarFalta("Escribe el valor del día");
    try {
      await guardarValorDia(negocioId, valor);
      avisar("Valor del día guardado");
    } catch (e) {
      avisarError(`No se pudo guardar (${errorTexto(e)})`);
    }
  }

  return (
    <Card>
      <div className="mb-1 flex items-center gap-2 font-semibold text-stone-800">
        <HandCoins className="h-5 w-5 text-amber-600" /> Nómina por días: valor del día
      </div>
      <p className="mb-3 text-xs text-stone-500">
        Regla general para cada día trabajado. Los días ya marcados conservan su valor; un día en que se pague más se edita en Nómina.
      </p>
      {error ? (
        <p className="text-xs text-rose-600">Ejecuta en Supabase el SQL <b>supabase/fase7o_nomina_dias.sql</b> para activar esta opción. ({error})</p>
      ) : (
        <div className="flex gap-2">
          <MoneyInput value={valor} onChange={setValor} className="flex-1" onEnter={guardar} />
          <Boton onClick={guardar} disabled={!listo}>Guardar</Boton>
        </div>
      )}
    </Card>
  );
}
