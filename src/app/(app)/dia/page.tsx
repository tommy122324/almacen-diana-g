"use client";
import { useMemo, useState, useRef, useEffect, type ReactNode } from "react";
import { Trash2, Plus, Pencil, Check, X, BarChart3, ReceiptText, LayoutGrid, List, Search, Package, ClipboardList, Sparkles } from "lucide-react";
import { useStore, cajaAyerDe, saldoDe } from "@/lib/store";
import { METODOS, METODO_LABEL, type MetodoPago, type Recibo, type Apartado } from "@/lib/types";
import { formatCOP, formatFechaLarga } from "@/lib/format";
import { hoyISO } from "@/lib/calc";
import { avisar, confirmarEliminar, avisarFalta, avisarError } from "@/lib/alerta";
import { MoneyInput } from "@/components/MoneyInput";
import { IngresosMetodoChart } from "@/components/Charts";
import { Card, Boton, Select, Input } from "@/components/ui";
import { CamposRecibo, crearReciboVenta, reciboVacio, type DatosRecibo } from "@/components/CamposRecibo";
import { ReciboModal } from "@/components/ReciboModal";
import { DictadoVoz } from "@/components/DictadoVoz";
import { celebrar } from "@/components/EscenasAbeja";
import { sonar } from "@/lib/sonidos";
import { agrupar, categoriaGasto, categoriaEntrada, COLOR_METODO, EMOJI_METODO, type Categoria } from "@/lib/categorias";

const CLAVE_ORGANIZAR = "cb-dia-organizar";

export default function RegistroDia() {
  const [fecha, setFecha] = useState(hoyISO());
  const [verGrafico, setVerGrafico] = useState(false);
  const [calculando, setCalculando] = useState(false);
  // Vista organizada por categorías (se recuerda en este dispositivo)
  const [organizado, setOrganizado] = useState(false);
  useEffect(() => {
    try {
      setOrganizado(localStorage.getItem(CLAVE_ORGANIZAR) === "1");
    } catch {}
  }, []);
  function alternarOrganizado() {
    const v = !organizado;
    setOrganizado(v);
    sonar("pop");
    try {
      localStorage.setItem(CLAVE_ORGANIZAR, v ? "1" : "0");
    } catch {}
  }

  const esAdmin = useStore((s) => s.esAdmin);
  const negocioId = useStore((s) => s.negocioActivoId);
  const ventas = useStore((s) => s.ventas);
  const gastos = useStore((s) => s.gastos);
  const entradas = useStore((s) => s.entradas);
  const apartados = useStore((s) => s.apartados);
  const cuadres = useStore((s) => s.cuadres);

  const agregarVenta = useStore((s) => s.agregarVenta);
  const miNombre = useStore((s) => s.miNombre);
  const [reciboAbierto, setReciboAbierto] = useState<Recibo | null>(null);

  async function registrarVenta(m: MetodoPago, monto: number, rec?: DatosRecibo) {
    const ventaId = await agregarVenta(fecha, m, monto);
    avisar("Venta agregada");
    if (!rec || !ventaId || !negocioId) return;
    try {
      const r = await crearReciboVenta({ negocioId, ventaId, fecha, metodo: m, total: monto, atendio: miNombre, datos: rec });
      setReciboAbierto(r);
    } catch (e) {
      console.error(e);
      avisarError("La venta quedó guardada, pero el recibo no se pudo crear (¿sin internet?). Puedes crearlo luego en Recibos.");
    }
  }
  const editarVenta = useStore((s) => s.editarVenta);
  const eliminarVenta = useStore((s) => s.eliminarVenta);
  const agregarGasto = useStore((s) => s.agregarGasto);
  const editarGasto = useStore((s) => s.editarGasto);
  const eliminarGasto = useStore((s) => s.eliminarGasto);
  const agregarEntrada = useStore((s) => s.agregarEntrada);
  const editarEntrada = useStore((s) => s.editarEntrada);
  const eliminarEntrada = useStore((s) => s.eliminarEntrada);
  const setCuadre = useStore((s) => s.setCuadre);
  const asegurarRango = useStore((s) => s.asegurarRango);

  // Cargar el día seleccionado si aún no está en memoria (el admin puede ir a fechas viejas)
  useEffect(() => {
    asegurarRango(fecha, fecha);
  }, [fecha, asegurarRango, negocioId]);

  // Datos del día seleccionado
  const dia = useMemo(() => {
    const f = (x: { negocioId: string; fecha: string }) => x.negocioId === negocioId && x.fecha === fecha;
    // Abonos de apartados hechos en esta fecha (cuentan como ganancia del día)
    const abonosDia = apartados
      .filter((a) => a.negocioId === negocioId)
      .flatMap((a) => a.abonos)
      .filter((ab) => ab.fecha === fecha);
    return {
      ventas: ventas.filter(f),
      gastos: gastos.filter(f),
      entradas: entradas.filter(f),
      cuadre: cuadres.find(f),
      abonos: abonosDia,
    };
  }, [ventas, gastos, entradas, cuadres, apartados, negocioId, fecha]);

  // Revisar vales: subrayado TEMPORAL de ventas ya comprobadas (no cambia las ventas)
  const claveRevision = `cb-revisar-${negocioId}-${fecha}`;
  const [revisando, setRevisando] = useState(false);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const g = localStorage.getItem(claveRevision);
      setRevisando(g !== null);
      setMarcadas(new Set(g ? (JSON.parse(g) as string[]) : []));
    } catch {
      setRevisando(false);
      setMarcadas(new Set());
    }
  }, [claveRevision]);
  function guardarRevision(s: Set<string>) {
    try {
      localStorage.setItem(claveRevision, JSON.stringify([...s]));
    } catch {}
  }
  function alternarRevision() {
    if (revisando) {
      try {
        localStorage.removeItem(claveRevision);
      } catch {}
      setRevisando(false);
      setMarcadas(new Set());
      sonar("whoosh");
    } else {
      setRevisando(true);
      setMarcadas(new Set());
      guardarRevision(new Set());
      sonar("pop");
    }
  }
  function marcarVenta(id: string) {
    const s = new Set(marcadas);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setMarcadas(s);
    guardarRevision(s);
    const todas = dia.ventas.length > 0 && dia.ventas.every((v) => s.has(v.id));
    if (todas && s.has(id)) {
      sonar("brillo");
      avisar("¡Todas las ventas revisadas! ✓");
    } else sonar(s.has(id) ? "pop" : "aviso");
  }

  const pagosApartadosHoy = useMemo(
    () =>
      apartados
        .filter((a) => a.negocioId === negocioId)
        .flatMap((a) => a.abonos.filter((ab) => ab.fecha === fecha).map((ab) => ({ ab, a }))),
    [apartados, negocioId, fecha],
  );

  const totalVentas = dia.ventas.reduce((s, v) => s + v.monto, 0);
  const totalGastos = dia.gastos.reduce((s, g) => s + g.monto, 0);
  const totalEntradas = dia.entradas.reduce((s, e) => s + e.monto, 0);
  const totalAbonos = dia.abonos.reduce((s, ab) => s + ab.monto, 0);
  const totalDia = totalVentas + totalEntradas + totalAbonos; // todo lo recibido
  const utilidad = totalDia - totalGastos;

  // Valor total de los APARTADOS creados este día. Se muestra SOLO en "Ventas"
  // (no entra a utilidad, efectivo ni total del día — los abonos siguen su lógica).
  const apartadosDelDia = apartados
    .filter((a) => a.negocioId === negocioId && a.tipo === "apartado" && a.fecha === fecha)
    .reduce((s, a) => s + a.valorTotal, 0);
  const ventasConApartados = totalVentas + apartadosDelDia;

  // Ingresos por método (ventas + abonos) del día — para el gráfico del cuadre
  const ingresosPorMetodo = useMemo(() => {
    const map = Object.fromEntries(METODOS.map((m) => [m, 0])) as Record<MetodoPago, number>;
    for (const v of dia.ventas) map[v.metodo] += v.monto;
    for (const ab of dia.abonos) map[ab.metodo ?? "efectivo"] += ab.monto;
    return METODOS.map((m) => ({ nombre: METODO_LABEL[m], valor: map[m] }));
  }, [dia]);

  // Cuadre de caja v2 — la caja de hoy usa estado local + guardado con retraso (sin lentitud)
  const cajaAyer = cajaAyerDe(cuadres, negocioId, fecha);
  const cajaGuardada = dia.cuadre?.efectivoReal ?? 0;
  const [cajaEdit, setCajaEdit] = useState<number | null>(null);
  const cajaTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    setCajaEdit(null); // al cambiar de día, vuelve a tomar el valor guardado
  }, [fecha]);
  const cajaHoy = cajaEdit ?? cajaGuardada; // lo que el usuario cuenta hoy
  function onCajaHoy(nv: number) {
    setCajaEdit(nv);
    setCalculando(true);
    if (cajaTimer.current) window.clearTimeout(cajaTimer.current);
    cajaTimer.current = window.setTimeout(() => {
      setCuadre(fecha, { efectivoReal: nv });
      setCalculando(false);
    }, 500);
  }
  const efectivoDia = dia.ventas.filter((v) => v.metodo === "efectivo").reduce((s, v) => s + v.monto, 0);
  const efectivoAbonos = dia.abonos.filter((ab) => (ab.metodo ?? "efectivo") === "efectivo").reduce((s, ab) => s + ab.monto, 0);
  // Utilidad en efectivo del día = ventas efectivo + abonos efectivo + entradas − gastos
  const utilidadEfectivo = efectivoDia + efectivoAbonos + totalEntradas - totalGastos;
  // Efectivo neto = utilidad efectivo + caja de ayer − caja de hoy
  const efectivoNeto = utilidadEfectivo + cajaAyer - cajaHoy;
  const cuadrado = dia.cuadre?.cuadrado ?? null;
  const diferencia = dia.cuadre?.diferencia ?? 0;

  async function borrar(accion: () => void) {
    if (await confirmarEliminar()) {
      accion();
      avisar("Eliminado");
    }
  }

  return (
    <div className="space-y-5">
      {reciboAbierto && <ReciboModal recibo={reciboAbierto} onCerrar={() => setReciboAbierto(null)} />}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-stone-800">Registro del día</h1>
          <p className="text-sm capitalize text-stone-500">{formatFechaLarga(fecha)}</p>
        </div>
        {esAdmin ? (
          <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="sm:w-auto" />
        ) : (
          <span className="rounded-xl bg-stone-100 px-3 py-2 text-sm font-medium text-stone-600">Hoy</span>
        )}
      </div>

      {/* Registro por voz */}
      <DictadoVoz fecha={fecha} />

      {/* Resumen del día */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MiniStat label="Ventas" value={ventasConApartados} tone="text-emerald-600" hint={apartadosDelDia > 0 ? "incluye apartados" : undefined} />
        <MiniStat label="Abonos" value={totalAbonos} tone="text-amber-600" />
        <MiniStat label="Entradas" value={totalEntradas} tone="text-sky-600" />
        <MiniStat label="Gastos" value={totalGastos} tone="text-rose-600" />
        <MiniStat label="Utilidad" value={utilidad} tone={utilidad >= 0 ? "text-stone-800" : "text-rose-600"} className="col-span-2 lg:col-span-1" />
      </div>

      {/* Organizar por categorías */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-stone-500">{organizado ? "Viendo todo organizado por método y categoría." : "Viendo en el orden en que se registró."}</p>
        <button
          onClick={alternarOrganizado}
          className={`group flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition-all duration-300 active:scale-95 ${
            organizado
              ? "cb-brillo bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-fuchsia-500/30"
              : "border border-amber-200 bg-white text-stone-700 shadow-sm hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md"
          }`}
        >
          {organizado ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4 transition-transform duration-500 group-hover:rotate-90" />}
          {organizado ? "Ver en orden" : "Organizar por categorías"}
          {!organizado && <Sparkles className="h-3.5 w-3.5 text-amber-500" />}
        </button>
      </div>

      {/* Ventas */}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-stone-800">Ventas por método de pago</h2>
          <button
            role="switch"
            aria-checked={revisando}
            onClick={alternarRevision}
            className={`flex items-center gap-2 rounded-full py-1 pl-3 pr-1 text-xs font-semibold transition-all duration-300 active:scale-95 ${
              revisando ? "bg-lime-100 text-lime-800 ring-1 ring-lime-300" : "bg-stone-100 text-stone-600 hover:bg-amber-50"
            }`}
          >
            🖍️ Revisar vales
            <span className={`relative h-5 w-9 rounded-full transition-colors duration-300 ${revisando ? "bg-lime-500" : "bg-stone-300"}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all duration-300 ${revisando ? "left-[18px]" : "left-0.5"}`} />
            </span>
          </button>
        </div>
        {revisando && (() => {
          const ok = dia.ventas.filter((v) => marcadas.has(v.id));
          const suma = ok.reduce((t, v) => t + v.monto, 0);
          const pct = dia.ventas.length ? Math.round((ok.length / dia.ventas.length) * 100) : 0;
          const listo = dia.ventas.length > 0 && ok.length === dia.ventas.length;
          return (
            <div className={`cb-aparecer mb-3 rounded-2xl border p-3 text-sm transition-colors duration-500 ${listo ? "border-emerald-200 bg-emerald-50" : "border-lime-200 bg-lime-50/60"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={listo ? "font-semibold text-emerald-700" : "text-lime-900"}>
                  {listo ? "✅ ¡Todo cuadra con los vales!" : "Toca cada venta cuando la compares con su vale."}
                </span>
                <button onClick={alternarRevision} className="rounded-lg px-2 py-1 text-xs font-semibold text-stone-500 hover:bg-white hover:text-rose-600">
                  Quitar subrayado
                </button>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                <div className="h-full rounded-full bg-gradient-to-r from-yellow-300 to-lime-400 transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-stone-500">
                <span>{ok.length} de {dia.ventas.length} revisadas</span>
                <span className="tabular-nums">{formatCOP(suma)} de {formatCOP(totalVentas)}</span>
              </div>
            </div>
          );
        })()}
        <AgregarVenta conRecibo={esAdmin} onAdd={registrarVenta} />
        {(() => {
          const fila = (v: (typeof dia.ventas)[number]) => (
            <FilaVenta
              key={v.id}
              metodo={v.metodo}
              monto={v.monto}
              puedeEditar={esAdmin}
              revisando={revisando}
              marcada={marcadas.has(v.id)}
              onMarcar={() => marcarVenta(v.id)}
              onEdit={(m, monto) => { editarVenta(v.id, m, monto); avisar(); }}
              onDelete={() => borrar(() => eliminarVenta(v.id))}
            />
          );
          if (dia.ventas.length === 0) return <div className="mt-3"><Vacio texto="Aún no hay ventas registradas hoy." /></div>;
          if (!organizado) return <div key="l" className="cb-lista mt-3 space-y-1">{dia.ventas.map(fila)}</div>;
          const grupos = agrupar(dia.ventas, (v) => ({ id: v.metodo, nombre: METODO_LABEL[v.metodo], emoji: EMOJI_METODO[v.metodo] ?? "💰", color: COLOR_METODO[v.metodo] ?? "from-stone-300 to-stone-400" }), (v) => v.monto);
          return (
            <div key="g" className="cb-lista mt-3 space-y-2">
              {grupos.map((g) => (
                <GrupoCategoria key={g.cat.id} cat={g.cat} total={g.total} n={g.items.length} totalGeneral={totalVentas}>
                  {g.items.map(fila)}
                </GrupoCategoria>
              ))}
            </div>
          );
        })()}
      </Card>

      {/* Gastos */}
      <Card>
        <h2 className="mb-3 font-semibold text-stone-800">Gastos</h2>
        <AgregarConcepto placeholder="¿En qué se gastó? (ej: aromáticas)" onAdd={(c, m) => { agregarGasto(fecha, c, m); avisar("Gasto agregado"); }} />
        {(() => {
          const fila = (g: (typeof dia.gastos)[number]) => (
            <FilaConcepto
              key={g.id}
              concepto={g.concepto}
              monto={g.monto}
              puedeEditar={esAdmin}
              onEdit={(c, m) => { editarGasto(g.id, c, m); avisar(); }}
              onDelete={() => borrar(() => eliminarGasto(g.id))}
            />
          );
          if (dia.gastos.length === 0) return <div className="mt-3"><Vacio texto="Sin gastos registrados hoy." /></div>;
          if (!organizado) return <div key="l" className="cb-lista mt-3 space-y-1">{dia.gastos.map(fila)}</div>;
          return (
            <div key="g" className="cb-lista mt-3 space-y-2">
              {agrupar(dia.gastos, (g) => categoriaGasto(g.concepto), (g) => g.monto).map((g) => (
                <GrupoCategoria key={g.cat.id} cat={g.cat} total={g.total} n={g.items.length} totalGeneral={totalGastos}>
                  {g.items.map(fila)}
                </GrupoCategoria>
              ))}
            </div>
          );
        })()}
      </Card>

      {/* Entradas */}
      <Card>
        <h2 className="mb-3 font-semibold text-stone-800">Otras entradas de dinero</h2>
        <AgregarEntrada fecha={fecha} onOtra={(c, m) => { agregarEntrada(fecha, c, m); avisar("Entrada agregada"); }} />
        {(() => {
          const fila = (e: (typeof dia.entradas)[number]) => (
            <FilaConcepto
              key={e.id}
              concepto={e.concepto}
              monto={e.monto}
              puedeEditar={esAdmin}
              onEdit={(c, m) => { editarEntrada(e.id, c, m); avisar(); }}
              onDelete={() => borrar(() => eliminarEntrada(e.id))}
            />
          );
          if (dia.entradas.length === 0) return <div className="mt-3"><Vacio texto="Sin otras entradas hoy." /></div>;
          if (!organizado) return <div key="l" className="cb-lista mt-3 space-y-1">{dia.entradas.map(fila)}</div>;
          return (
            <div key="g" className="cb-lista mt-3 space-y-2">
              {agrupar(dia.entradas, (e) => categoriaEntrada(e.concepto), (e) => e.monto).map((g) => (
                <GrupoCategoria key={g.cat.id} cat={g.cat} total={g.total} n={g.items.length} totalGeneral={totalEntradas}>
                  {g.items.map(fila)}
                </GrupoCategoria>
              ))}
            </div>
          );
        })()}
        {pagosApartadosHoy.length > 0 && (
          <div className="mt-4 rounded-2xl border border-amber-100 bg-amber-50/40 p-3">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-amber-800">
              <span className="flex items-center gap-1.5"><Package className="h-3.5 w-3.5" /> Pagos de apartados y pedidos hoy</span>
              <span className="tabular-nums">{formatCOP(totalAbonos)}</span>
            </div>
            <div className="cb-lista space-y-0.5">
              {pagosApartadosHoy.map(({ ab, a }) => (
                <div key={ab.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm">
                  {a.tipo === "pedido" ? <ClipboardList className="h-3.5 w-3.5 shrink-0 text-sky-500" /> : <Package className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                  <span className="min-w-0 flex-1 truncate text-stone-700">
                    {a.cliente} <span className="text-xs text-stone-400">· {METODO_LABEL[ab.metodo ?? "efectivo"]}{saldoDe(a) === 0 ? " · pagado ✓" : ""}</span>
                  </span>
                  <span className="font-medium tabular-nums text-stone-800">{formatCOP(ab.monto)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Cuadre de caja (solo admin) */}
      {esAdmin && (
      <Card>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-stone-800">Cuadre de caja</h2>
          <Boton variant="outline" onClick={() => setVerGrafico((v) => !v)}>
            <BarChart3 className="h-4 w-4" /> {verGrafico ? "Ocultar gráfico" : "Ver ingresos por método"}
          </Boton>
        </div>
        <p className="mb-3 text-xs text-stone-500">
          Efectivo neto = utilidad en efectivo + caja de ayer − caja de hoy.
        </p>

        {/* Gráfico de ingresos por método (opcional) */}
        {verGrafico && (
          <div className="mb-4 rounded-xl border border-stone-200 bg-stone-50 p-3">
            <div className="mb-1 text-sm font-medium text-stone-700">Ingresos del día por método de pago</div>
            <IngresosMetodoChart data={ingresosPorMetodo} />
          </div>
        )}

        {/* Datos base */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-stone-50 px-3 py-2">
            <div className="text-xs text-stone-500">Caja de ayer</div>
            <div className="mt-0.5 text-right font-semibold tabular-nums text-stone-700">{formatCOP(cajaAyer)}</div>
          </div>
          <div className="rounded-xl bg-stone-50 px-3 py-2">
            <div className="text-xs text-stone-500">Utilidad en efectivo (hoy)</div>
            <div className="mt-0.5 text-right font-semibold tabular-nums text-stone-700">{formatCOP(utilidadEfectivo)}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-amber-700">¿Cuánto quedó hoy en la caja?</div>
            <MoneyInput value={cajaHoy} onChange={onCajaHoy} className="mt-1" />
          </div>
        </div>

        {/* Efectivo neto + ¿Cuadró? */}
        <div
          className={`mt-3 rounded-xl border-2 p-4 transition-colors ${
            cuadrado === true ? "border-emerald-300 bg-emerald-50" : cuadrado === false ? "border-rose-300 bg-rose-50" : "border-stone-200 bg-stone-50"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-stone-600">Efectivo neto del día</div>
              {calculando ? (
                <div className="mt-1 text-lg font-semibold text-stone-400">Calculando…</div>
              ) : (
                <div className={`mt-1 text-2xl font-bold tabular-nums ${efectivoNeto >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {formatCOP(efectivoNeto)}
                </div>
              )}
            </div>
            {!calculando && (
              <div className="text-right">
                <div className="mb-1 text-xs font-medium text-stone-600">¿La caja cuadró?</div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCuadre(fecha, { cuadrado: true, diferencia: 0 })}
                    className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${cuadrado === true ? "bg-emerald-500 text-white" : "border border-stone-300 bg-white text-stone-600 hover:bg-emerald-50"}`}
                  >
                    Sí ✓
                  </button>
                  <button
                    onClick={() => setCuadre(fecha, { cuadrado: false })}
                    className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${cuadrado === false ? "bg-rose-500 text-white" : "border border-stone-300 bg-white text-stone-600 hover:bg-rose-50"}`}
                  >
                    No ✗
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Si NO cuadró: pedir la diferencia (con signo) */}
          {cuadrado === false && (
            <div className="mt-3 border-t border-rose-200 pt-3">
              <div className="text-xs font-medium text-rose-700">¿Cuál fue la diferencia?</div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-stone-300 bg-white p-0.5 text-sm">
                  <button
                    onClick={() => setCuadre(fecha, { diferencia: Math.abs(diferencia) })}
                    className={`rounded-md px-3 py-1 font-semibold ${diferencia >= 0 ? "bg-emerald-500 text-white" : "text-stone-500"}`}
                  >
                    Sobró +
                  </button>
                  <button
                    onClick={() => setCuadre(fecha, { diferencia: -Math.abs(diferencia) })}
                    className={`rounded-md px-3 py-1 font-semibold ${diferencia < 0 ? "bg-rose-500 text-white" : "text-stone-500"}`}
                  >
                    Faltó −
                  </button>
                </div>
                <MoneyInput
                  value={Math.abs(diferencia)}
                  onChange={(nv) => setCuadre(fecha, { diferencia: diferencia < 0 ? -nv : nv })}
                  className="sm:w-40"
                />
              </div>
            </div>
          )}

          {/* Estado del día */}
          {cuadrado === true && <div className="mt-2 text-sm font-semibold text-emerald-700">🟢 Día cuadrado</div>}
          {cuadrado === false && <div className="mt-2 text-sm font-semibold text-rose-700">🔴 Día con descuadre</div>}
        </div>

        {/* Total del día contando TODOS los métodos */}
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-stone-800">Total del día (todos los métodos)</div>
              <div className="text-xs text-stone-500">Efectivo + Nequi + DaviPlata + Tarjetas + Sistecrédito + Addi + entradas + abonos</div>
            </div>
            <div className="text-2xl font-bold tabular-nums text-amber-700">{formatCOP(totalDia)}</div>
          </div>
        </div>
      </Card>
      )}
    </div>
  );
}

function MiniStat({ label, value, tone, hint, className = "" }: { label: string; value: number; tone: string; hint?: string; className?: string }) {
  return (
    <div className={`min-w-0 rounded-2xl border border-amber-100 bg-white p-3 shadow-[0_1px_2px_rgba(120,53,15,0.04),0_6px_16px_-10px_rgba(120,53,15,0.15)] ${className}`}>
      <div className="text-xs text-stone-500">{label}</div>
      <div className={`mt-0.5 truncate text-lg font-bold tabular-nums ${tone}`}>{formatCOP(value)}</div>
      {hint && <div className="text-[10px] text-stone-400">{hint}</div>}
    </div>
  );
}

function Vacio({ texto }: { texto: string }) {
  return <p className="px-2 py-1 text-sm text-stone-400">{texto}</p>;
}

/** Fila de venta con edición en línea (método + monto). */
function FilaVenta({
  metodo,
  monto,
  puedeEditar,
  revisando = false,
  marcada = false,
  onMarcar,
  onEdit,
  onDelete,
}: {
  metodo: MetodoPago;
  monto: number;
  puedeEditar: boolean;
  revisando?: boolean;
  marcada?: boolean;
  onMarcar?: () => void;
  onEdit: (m: MetodoPago, monto: number) => void;
  onDelete: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [m, setM] = useState<MetodoPago>(metodo);
  const [v, setV] = useState(monto);

  if (editando) {
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-2 sm:flex-row sm:items-center">
        <Select value={m} onChange={(e) => setM(e.target.value as MetodoPago)} className="sm:w-52">
          {METODOS.map((x) => (
            <option key={x} value={x}>{METODO_LABEL[x]}</option>
          ))}
        </Select>
        <MoneyInput value={v} onChange={setV} className="flex-1" onEnter={() => { onEdit(m, v); setEditando(false); }} />
        <div className="flex gap-1">
          <Boton onClick={() => { onEdit(m, v); setEditando(false); }}><Check className="h-4 w-4" /></Boton>
          <Boton variant="ghost" onClick={() => { setM(metodo); setV(monto); setEditando(false); }}><X className="h-4 w-4" /></Boton>
        </div>
      </div>
    );
  }
  return (
    <div
      onClick={revisando ? onMarcar : undefined}
      className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm ${
        revisando ? `cb-resaltado cursor-pointer select-none ${marcada ? "cb-resaltado-on" : "hover:bg-lime-50"}` : "hover:bg-stone-50"
      }`}
    >
      {revisando && (
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all duration-300 ${marcada ? "scale-110 border-lime-500 bg-lime-500 text-white" : "border-stone-300 bg-white"}`}>
          {marcada && <Check className="cb-pop h-3.5 w-3.5" />}
        </span>
      )}
      <span className={`flex-1 text-stone-700 ${marcada ? "cb-subrayado" : ""}`}>{METODO_LABEL[metodo]}</span>
      <span className={`tabular-nums font-medium text-stone-800 ${marcada ? "cb-subrayado" : ""}`}>{formatCOP(monto)}</span>
      {puedeEditar && (
        <>
          <button onClick={(e) => { e.stopPropagation(); setEditando(true); }} className="text-stone-300 hover:text-amber-600"><Pencil className="h-4 w-4" /></button>
          <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="text-stone-300 hover:text-rose-500"><Trash2 className="h-4 w-4" /></button>
        </>
      )}
    </div>
  );
}

/** Fila de concepto (gasto/entrada) con edición en línea. */
function FilaConcepto({
  concepto,
  monto,
  puedeEditar,
  onEdit,
  onDelete,
}: {
  concepto: string;
  monto: number;
  puedeEditar: boolean;
  onEdit: (c: string, monto: number) => void;
  onDelete: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [c, setC] = useState(concepto);
  const [v, setV] = useState(monto);

  if (editando) {
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-2 sm:flex-row sm:items-center">
        <Input value={c} onChange={(e) => setC(e.target.value)} className="flex-1" />
        <MoneyInput value={v} onChange={setV} className="sm:w-40" onEnter={() => { onEdit(c, v); setEditando(false); }} />
        <div className="flex gap-1">
          <Boton onClick={() => { onEdit(c, v); setEditando(false); }}><Check className="h-4 w-4" /></Boton>
          <Boton variant="ghost" onClick={() => { setC(concepto); setV(monto); setEditando(false); }}><X className="h-4 w-4" /></Boton>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-stone-50">
      <span className="flex-1 text-stone-700">{concepto}</span>
      <span className="tabular-nums font-medium text-stone-800">{formatCOP(monto)}</span>
      {puedeEditar && (
        <>
          <button onClick={() => setEditando(true)} className="text-stone-300 hover:text-amber-600"><Pencil className="h-4 w-4" /></button>
          <button onClick={onDelete} className="text-stone-300 hover:text-rose-500"><Trash2 className="h-4 w-4" /></button>
        </>
      )}
    </div>
  );
}

function AgregarVenta({ onAdd, conRecibo }: { onAdd: (m: MetodoPago, monto: number, rec?: DatosRecibo) => void; conRecibo: boolean }) {
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [monto, setMonto] = useState(0);
  const [recibo, setRecibo] = useState(false);
  const [datos, setDatos] = useState<DatosRecibo>(reciboVacio);
  function add() {
    if (monto <= 0) {
      avisarFalta("Escribe el monto de la venta.");
      return;
    }
    if (recibo && datos.telefono.replace(/\D/g, "").length < 7) {
      avisarFalta("Escribe el WhatsApp del cliente para enviarle el recibo.");
      return;
    }
    onAdd(metodo, monto, recibo ? datos : undefined);
    setMonto(0);
    if (recibo) {
      setDatos(reciboVacio);
      setRecibo(false);
    }
  }
  return (
    <div className="space-y-3">
    {conRecibo && (
      <button
        type="button"
        onClick={() => setRecibo((v) => !v)}
        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${recibo ? "border-emerald-300 bg-emerald-50" : "border-amber-100 bg-amber-50/50 hover:bg-amber-50"}`}
      >
        <ReceiptText className={`h-5 w-5 shrink-0 ${recibo ? "text-emerald-600" : "text-amber-600"}`} />
        <span className="flex-1">
          <span className="block text-sm font-semibold text-stone-800">Enviar recibo al cliente</span>
          <span className="block text-xs text-stone-500">Imagen del recibo para mandarle por WhatsApp</span>
        </span>
        <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${recibo ? "bg-emerald-500" : "bg-stone-300"}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${recibo ? "left-[22px]" : "left-0.5"}`} />
        </span>
      </button>
    )}
    {conRecibo && recibo && <CamposRecibo datos={datos} onChange={setDatos} />}
    <div className="flex flex-col gap-2 sm:flex-row">
      <Select value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)} className="sm:w-52">
        {METODOS.map((m) => (
          <option key={m} value={m}>{METODO_LABEL[m]}</option>
        ))}
      </Select>
      <MoneyInput value={monto} onChange={setMonto} onEnter={add} className="flex-1" />
      <Boton onClick={add}>
        <Plus className="h-4 w-4" /> {recibo ? "Agregar y crear recibo" : "Agregar"}
      </Boton>
    </div>
    </div>
  );
}

function AgregarConcepto({ placeholder, onAdd }: { placeholder: string; onAdd: (c: string, m: number) => void }) {
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState(0);
  function add() {
    if (monto <= 0) {
      avisarFalta("Escribe el monto.");
      return;
    }
    onAdd(concepto, monto);
    setConcepto("");
    setMonto(0);
  }
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Input
        value={concepto}
        onChange={(e) => setConcepto(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && add()}
        placeholder={placeholder}
        className="flex-1"
      />
      <MoneyInput value={monto} onChange={setMonto} onEnter={add} className="sm:w-40" />
      <Boton onClick={add}>
        <Plus className="h-4 w-4" /> Agregar
      </Boton>
    </div>
  );
}

/** Encabezado de un grupo (método o categoría) con barra de participación animada. */
function GrupoCategoria({ cat, total, n, totalGeneral, children }: { cat: Categoria; total: number; n: number; totalGeneral: number; children: ReactNode }) {
  const pct = totalGeneral ? (total / totalGeneral) * 100 : 0;
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-100 bg-white shadow-[0_1px_2px_rgba(120,53,15,0.04)]">
      <div className="flex items-center gap-3 bg-gradient-to-r from-[#fffaf2] to-white px-3 py-2.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${cat.color} text-base shadow-sm`}>{cat.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate font-semibold text-stone-800">{cat.nombre}</span>
            <span className="font-bold tabular-nums text-stone-800">{formatCOP(total)}</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
              <div className={`cb-barra h-full rounded-full bg-gradient-to-r ${cat.color}`} style={{ width: `${pct}%` }} />
            </div>
            <span className="shrink-0 text-[11px] tabular-nums text-stone-400">
              {n} · {pct.toFixed(0)}%
            </span>
          </div>
        </div>
      </div>
      <div className="border-t border-stone-100 px-1 py-1">{children}</div>
    </div>
  );
}

const soloDig = (t: string) => t.replace(/\D/g, "");
const esSoloNumero = (q: string) => {
  const d = soloDig(q);
  return d.length > 0 && d.length === q.replace(/[\s.$,]/g, "").length;
};

/** "Otras entradas": entrada normal o pago de un apartado/pedido (abono, sin duplicar). */
function AgregarEntrada({ fecha, onOtra }: { fecha: string; onOtra: (c: string, m: number) => void }) {
  const [modo, setModo] = useState<"otra" | "apartado">("otra");
  return (
    <div className="space-y-3">
      <div className="relative grid grid-cols-2 rounded-2xl bg-stone-100/80 p-1 text-sm font-semibold">
        <span
          className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-xl bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          style={{ transform: modo === "apartado" ? "translateX(100%)" : "none" }}
        />
        <button onClick={() => setModo("otra")} className={`relative z-10 rounded-xl py-2 transition-colors ${modo === "otra" ? "text-stone-800" : "text-stone-500"}`}>
          💵 Otra entrada
        </button>
        <button
          onClick={() => {
            setModo("apartado");
            sonar("pop");
          }}
          className={`relative z-10 rounded-xl py-2 transition-colors ${modo === "apartado" ? "text-amber-700" : "text-stone-500"}`}
        >
          📦 Pago de apartado
        </button>
      </div>
      <div key={modo} className="cb-aparecer">
        {modo === "otra" ? <AgregarConcepto placeholder="¿De qué entró? (ej: préstamo, base)" onAdd={onOtra} /> : <PagoApartado fecha={fecha} />}
      </div>
    </div>
  );
}

function PagoApartado({ fecha }: { fecha: string }) {
  const negocioId = useStore((s) => s.negocioActivoId);
  const apartados = useStore((s) => s.apartados);
  const abonar = useStore((s) => s.abonarApartado);
  const agregarApartado = useStore((s) => s.agregarApartado);
  const [busqueda, setBusqueda] = useState("");
  const [sel, setSel] = useState<Apartado | null>(null);
  const [monto, setMonto] = useState(0);
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [nuevo, setNuevo] = useState(false);
  const [nCliente, setNCliente] = useState("");
  const [nDesc, setNDesc] = useState("");
  const [nValor, setNValor] = useState(0);
  const [nTipo, setNTipo] = useState<"apartado" | "pedido">("apartado");

  const pendientes = useMemo(
    () => apartados.filter((a) => a.negocioId === negocioId && saldoDe(a) > 0).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [apartados, negocioId],
  );
  const resultados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return pendientes.slice(0, 5);
    const dig = soloDig(q);
    return pendientes
      .filter((a) =>
        esSoloNumero(q)
          ? String(saldoDe(a)).includes(dig) || String(a.valorTotal).includes(dig) || soloDig(a.telefono).includes(dig)
          : a.cliente.toLowerCase().includes(q) || a.descripcion.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [pendientes, busqueda]);

  function elegir(a: Apartado) {
    setSel(a);
    setMonto(saldoDe(a));
    setMetodo("efectivo");
    sonar("pop");
  }

  function pagar() {
    if (!sel) return;
    if (monto <= 0) return avisarFalta("Escribe cuánto pagó.");
    const saldo = saldoDe(sel);
    if (monto > saldo) return avisarFalta(`El pago no puede ser mayor al saldo (${formatCOP(saldo)}).`);
    abonar(sel.id, fecha, monto, metodo);
    if (monto >= saldo) {
      celebrar({ tipo: "pagado", emoji: "💰", titulo: `¡${sel.tipo === "pedido" ? "Pedido" : "Apartado"} pagado completo!`, mensaje: `${sel.cliente} terminó de pagar.` });
    } else avisar(`Abono registrado · queda ${formatCOP(saldo - monto)}`);
    setSel(null);
    setBusqueda("");
    setMonto(0);
  }

  function abrirNuevo() {
    const q = busqueda.trim();
    if (esSoloNumero(q)) {
      setNValor(Number(soloDig(q)));
      setNCliente("");
    } else {
      setNCliente(q);
      setNValor(0);
    }
    setNuevo(true);
  }

  async function crearPagado() {
    if (!nCliente.trim()) return avisarFalta("Escribe el nombre del cliente.");
    if (nValor <= 0) return avisarFalta("Escribe el valor.");
    await agregarApartado({ tipo: nTipo, descripcion: nDesc, fecha, cliente: nCliente, telefono: "", valorTotal: nValor, abonoInicial: nValor, metodoInicial: metodo });
    celebrar({ tipo: "pagado", emoji: "💰", titulo: `¡${nTipo === "pedido" ? "Pedido" : "Apartado"} registrado y pagado!`, mensaje: `${nCliente.trim()} · ${formatCOP(nValor)}` });
    setNuevo(false);
    setBusqueda("");
    setNCliente("");
    setNDesc("");
    setNValor(0);
  }

  const selectMetodo = (
    <Select value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)} className="sm:w-44">
      {METODOS.map((m) => (
        <option key={m} value={m}>
          {METODO_LABEL[m]}
        </option>
      ))}
    </Select>
  );

  if (nuevo) {
    return (
      <div className="cb-aparecer space-y-3 rounded-2xl border border-amber-200 bg-[#fffaf2] p-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-stone-800">Nuevo, ya pagado</span>
          <button onClick={() => setNuevo(false)} className="rounded-lg p-1 text-stone-400 hover:bg-stone-100" aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex gap-1 text-xs font-semibold">
          {(["apartado", "pedido"] as const).map((x) => (
            <button key={x} onClick={() => setNTipo(x)} className={`rounded-full px-3 py-1 transition ${nTipo === x ? "bg-amber-500 text-white" : "bg-white text-stone-500 ring-1 ring-stone-200"}`}>
              {x === "apartado" ? "Apartado" : "Pedido"}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input value={nCliente} onChange={(e) => setNCliente(e.target.value)} placeholder="Nombre del cliente" />
          <Input value={nDesc} onChange={(e) => setNDesc(e.target.value)} placeholder="¿Qué se llevó? (opcional)" />
          <MoneyInput value={nValor} onChange={setNValor} placeholder="Valor" />
          {selectMetodo}
        </div>
        <Boton onClick={crearPagado} className="w-full">
          <Check className="h-4 w-4" /> Guardar como pagado
        </Boton>
        <p className="text-center text-[11px] text-stone-400">Queda como {nTipo} completado: se suma en Abonos (no se duplica en entradas).</p>
      </div>
    );
  }

  if (sel) {
    const saldo = saldoDe(sel);
    return (
      <div className="cb-aparecer space-y-3 rounded-2xl border border-amber-200 bg-[#fffaf2] p-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm">
            {sel.tipo === "pedido" ? <ClipboardList className="h-5 w-5" /> : <Package className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-stone-800">{sel.cliente}</div>
            {sel.descripcion && <div className="truncate text-xs text-stone-500">{sel.descripcion}</div>}
            <div className="mt-0.5 text-xs text-stone-500">
              Valor {formatCOP(sel.valorTotal)} · Saldo <b className="text-rose-600">{formatCOP(saldo)}</b>
            </div>
          </div>
          <button onClick={() => setSel(null)} className="rounded-lg p-1 text-stone-400 hover:bg-stone-100" aria-label="Cambiar">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <MoneyInput value={monto} onChange={setMonto} onEnter={pagar} className="flex-1" autoFocus />
          {selectMetodo}
          <Boton onClick={pagar}>
            <Check className="h-4 w-4" /> {monto >= saldo ? "Pagar todo" : "Abonar"}
          </Boton>
        </div>
        {monto < saldo && monto > 0 && <p className="text-[11px] text-stone-500">Quedaría debiendo {formatCOP(saldo - monto)}.</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Busca por nombre del cliente o por valor…" className="pl-9" />
      </div>
      <div key={busqueda.trim() ? "r" : "u"} className="cb-lista space-y-1">
        {!busqueda.trim() && pendientes.length > 0 && <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-stone-400">Últimos pendientes</p>}
        {resultados.map((a) => (
          <button
            key={a.id}
            onClick={() => elegir(a)}
            className="flex w-full items-center gap-3 rounded-xl border border-stone-100 bg-white px-3 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-200 hover:shadow-md active:scale-[0.99]"
          >
            {a.tipo === "pedido" ? <ClipboardList className="h-4 w-4 shrink-0 text-sky-500" /> : <Package className="h-4 w-4 shrink-0 text-amber-500" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-stone-800">{a.cliente}</span>
              {a.descripcion && <span className="block truncate text-xs text-stone-500">{a.descripcion}</span>}
            </span>
            <span className="text-right">
              <span className="block text-[10px] uppercase text-stone-400">Saldo</span>
              <span className="block text-sm font-bold tabular-nums text-rose-600">{formatCOP(saldoDe(a))}</span>
            </span>
          </button>
        ))}
        {busqueda.trim() && resultados.length === 0 && <p className="px-1 py-1 text-sm text-stone-400">No se encontró un apartado pendiente con eso.</p>}
      </div>
      <button
        onClick={abrirNuevo}
        className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-amber-200 px-3 py-2.5 text-sm font-semibold text-amber-700 transition hover:border-amber-300 hover:bg-amber-50"
      >
        <Plus className="h-4 w-4" /> {busqueda.trim() && resultados.length === 0 ? "No está: registrarlo nuevo ya pagado" : "Registrar uno nuevo ya pagado"}
      </button>
    </div>
  );
}
