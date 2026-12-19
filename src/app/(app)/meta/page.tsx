"use client";
// ─── Meta de diciembre (solo admin): ve la plata, fija las 2 metas y genera el link
// para las colaboradoras (ese link muestra SOLO porcentajes). ───
import { useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, Link2, RefreshCw, Save, MessageCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { hoyISO, filtrar } from "@/lib/calc";
import { formatCOP } from "@/lib/format";
import { avisar, avisarError, avisarFalta, confirmar } from "@/lib/alerta";
import { sonar } from "@/lib/sonidos";
import { ritmo, mensajeMeta } from "@/lib/metaCalc";
import { obtenerMetaEspecial, guardarMetaEspecial, generarLinkMeta, type MetaEspecial } from "@/lib/metaNavidad";
import { EscenaNavidad, BarraMeta, ConfetiNavidad, BotonMusica } from "@/components/Navidad";
import { Card, Boton, Input, Field } from "@/components/ui";
import { MoneyInput } from "@/components/MoneyInput";

const errorTexto = (e: unknown) => {
  const x = e as { code?: string; message?: string };
  return [x?.code, x?.message].filter(Boolean).join(" · ");
};

export default function MetaNavidadPage() {
  const esAdmin = useStore((s) => s.esAdmin);
  if (!esAdmin) {
    return (
      <Card>
        <p className="text-stone-500">Esta sección es solo para el administrador.</p>
      </Card>
    );
  }
  return <MetaAdmin />;
}

function MetaAdmin() {
  const negocioId = useStore((s) => s.negocioActivoId);
  const negocios = useStore((s) => s.negocios);
  const ventas = useStore((s) => s.ventas);
  const apartados = useStore((s) => s.apartados);
  const asegurarRango = useStore((s) => s.asegurarRango);
  const hoy = hoyISO();
  const anio = hoy.slice(0, 4);
  const negocio = negocios.find((n) => n.id === negocioId)?.nombre ?? "";

  const [meta, setMeta] = useState<MetaEspecial | null>(null);
  const [anterior, setAnterior] = useState<MetaEspecial | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  // Formulario
  const [titulo, setTitulo] = useState(`Meta de diciembre ${anio}`);
  const [desde, setDesde] = useState(`${anio}-12-01`);
  const [hasta, setHasta] = useState(`${anio}-12-31`);
  const [meta1, setMeta1] = useState(141_000_000);
  const [premio1, setPremio1] = useState("Pago extra para el equipo");
  const [meta2, setMeta2] = useState(151_000_000);
  const [premio2, setPremio2] = useState("Paseo a la finca");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!negocioId) return;
    setCargando(true);
    obtenerMetaEspecial(negocioId)
      .then((encontrada) => {
        // Si ya pasó la fecha final, la meta se quita (y su link deja de servir)
        const terminada = encontrada && hoy > encontrada.hasta ? encontrada : null;
        const m = terminada ? null : encontrada;
        setAnterior(terminada);
        setMeta(m);
        setError("");
        if (m) {
          setTitulo(m.titulo);
          setDesde(m.desde);
          setHasta(m.hasta);
          setMeta1(m.meta1);
          setPremio1(m.premio1);
          setMeta2(m.meta2);
          setPremio2(m.premio2);
          sonar("navidad");
        }
      })
      .catch((e) => setError(errorTexto(e) || "Error desconocido"))
      .finally(() => setCargando(false));
  }, [negocioId, hoy]);

  // Que estén cargadas todas las ventas del periodo de la meta
  useEffect(() => {
    if (meta) asegurarRango(meta.desde, meta.hasta);
  }, [meta, asegurarRango]);

  // "Ventas" igual que en el Panel: ventas del día + valor de los apartados creados en el periodo
  const total = useMemo(() => {
    if (!meta || !negocioId) return 0;
    const p = { desde: meta.desde, hasta: meta.hasta };
    const v = filtrar(ventas, negocioId, p).reduce((s, x) => s + x.monto, 0);
    const a = filtrar(apartados, negocioId, p).filter((x) => x.tipo === "apartado").reduce((s, x) => s + x.valorTotal, 0);
    return v + a;
  }, [meta, negocioId, ventas, apartados]);

  async function guardar() {
    if (!negocioId) return;
    if (meta1 <= 0 || meta2 <= 0) return avisarFalta("Escribe el valor de las 2 metas");
    if (!desde || !hasta || hasta < desde) return avisarFalta("Revisa las fechas de la meta");
    setGuardando(true);
    try {
      const m = await guardarMetaEspecial(
        { negocioId, titulo: titulo.trim() || "Meta de diciembre", desde, hasta, meta1, premio1: premio1.trim() || "Meta 1", meta2, premio2: premio2.trim() || "Meta 2" },
        meta?.id,
      );
      setMeta(m);
      avisar("Metas guardadas 🎄");
      sonar("navidad");
    } catch (e) {
      avisarError(`No se pudo guardar (${errorTexto(e)})`);
    } finally {
      setGuardando(false);
    }
  }

  if (error) {
    return (
      <Card>
        <p className="font-semibold text-rose-600">No se pudo cargar la Meta de diciembre.</p>
        <p className="mt-1 text-sm text-stone-500">
          Si es la primera vez, ejecuta en Supabase (SQL Editor) el archivo <b>supabase/fase7q_meta_navidad.sql</b> y recarga.
        </p>
        <p className="mt-2 text-xs text-stone-400">Detalle: {error}</p>
      </Card>
    );
  }
  if (cargando) return <Card><div className="h-40 animate-pulse rounded-xl bg-amber-50" /></Card>;

  const rt = meta ? ritmo(meta.desde, meta.hasta, hoy) : null;
  const pct1 = meta && meta.meta1 > 0 ? (total / meta.meta1) * 100 : 0;
  const pct2 = meta && meta.meta2 > 0 ? (total / meta.meta2) * 100 : 0;

  return (
    <div className="space-y-5">
      {meta && rt ? (
        <EscenaNavidad>
          {(pct1 >= 100 || pct2 >= 100) && <ConfetiNavidad />}
          <div className="px-4 pb-36 pt-20 sm:px-8 sm:pt-24">
            <div className="text-center">
              {negocio && <div className="nav-chip inline-block rounded-full px-4 py-1 text-xs font-bold uppercase tracking-[0.2em] text-amber-100">{negocio}</div>}
              <h1 className="nav-titulo mt-3 text-3xl font-black leading-tight sm:text-5xl">🎄 {meta.titulo}</h1>
              <div className="mt-3 text-sm font-semibold text-white/80">
                Vendido en el periodo: <span className="text-lg font-black text-white">{formatCOP(total)}</span>
              </div>
              {rt.estado === "en-curso" && (
                <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-bold text-white">
                  <span className="nav-chip rounded-full px-3 py-1">⏳ Quedan {rt.restantes} {rt.restantes === 1 ? "día" : "días"}</span>
                  <span className="nav-chip rounded-full px-3 py-1">Día {rt.transcurridos} de {rt.total}</span>
                  <span className="nav-chip rounded-full px-3 py-1">Promedio: {formatCOP(total / Math.max(1, rt.transcurridos))} / día</span>
                </div>
              )}
            </div>
            <div className="mx-auto mt-8 max-w-3xl space-y-6">
              <BarraMeta
                emoji="💰"
                titulo="Meta 1"
                premio={meta.premio1}
                pct={pct1}
                mensaje={mensajeMeta(pct1, meta.premio1, rt)}
                extra={<PlataMeta meta={meta.meta1} total={total} restantes={rt.restantes} />}
              />
              <BarraMeta
                emoji="🏡"
                titulo="Meta 2"
                premio={meta.premio2}
                pct={pct2}
                mensaje={mensajeMeta(pct2, meta.premio2, rt)}
                retraso={450}
                extra={<PlataMeta meta={meta.meta2} total={total} restantes={rt.restantes} />}
              />
            </div>
            <div className="mt-6 flex justify-center">
              <BotonMusica />
            </div>
          </div>
        </EscenaNavidad>
      ) : (
        <Card className="text-center">
          <div className="text-5xl">🎄🎅🎁</div>
          <h1 className="mt-2 text-2xl font-bold text-stone-800">Meta de diciembre</h1>
          <p className="mt-1 text-sm text-stone-500">Fija las 2 metas abajo y guarda. Las barras se llenan solas con las ventas del periodo.</p>
          {anterior && (
            <p className="mx-auto mt-3 max-w-md rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
              La meta anterior (&quot;{anterior.titulo}&quot;) ya terminó y su link dejó de funcionar. Crea la nueva meta y genera un link nuevo.
            </p>
          )}
        </Card>
      )}

      {meta && <LinkColaboradoras meta={meta} onToken={(token) => setMeta({ ...meta, token })} />}

      <Card>
        <h2 className="mb-1 font-semibold text-stone-800">⚙️ Configurar metas</h2>
        <p className="mb-3 text-xs text-stone-500">Cuenta igual que &quot;Ventas&quot; en el Panel: ventas del día + valor de los apartados creados en esas fechas, solo de este almacén.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Título">
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </Field>
          <Field label="Desde">
            <Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
          </Field>
          <Field label="Hasta">
            <Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
          </Field>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-2xl border border-amber-100 bg-amber-50/40 p-3">
            <div className="text-sm font-semibold text-stone-700">💰 Meta 1</div>
            <Field label="Valor de la meta">
              <MoneyInput value={meta1} onChange={setMeta1} />
            </Field>
            <Field label="Premio">
              <Input value={premio1} onChange={(e) => setPremio1(e.target.value)} />
            </Field>
          </div>
          <div className="space-y-2 rounded-2xl border border-amber-100 bg-amber-50/40 p-3">
            <div className="text-sm font-semibold text-stone-700">🏡 Meta 2</div>
            <Field label="Valor de la meta">
              <MoneyInput value={meta2} onChange={setMeta2} />
            </Field>
            <Field label="Premio">
              <Input value={premio2} onChange={(e) => setPremio2(e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <Boton onClick={guardar} disabled={guardando}>
            <Save className="h-4 w-4" /> {guardando ? "Guardando…" : "Guardar metas"}
          </Boton>
        </div>
      </Card>
    </div>
  );
}

/** Lo que solo ve el admin: la plata de cada meta. */
function PlataMeta({ meta, total, restantes }: { meta: number; total: number; restantes: number }) {
  const falta = Math.max(0, meta - total);
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-white/80 sm:grid-cols-4">
      <div className="rounded-xl bg-black/20 p-2">
        Meta<div className="text-sm font-bold text-white">{formatCOP(meta)}</div>
      </div>
      <div className="rounded-xl bg-black/20 p-2">
        Vendido<div className="text-sm font-bold text-white">{formatCOP(total)}</div>
      </div>
      <div className="rounded-xl bg-black/20 p-2">
        Falta<div className="text-sm font-bold text-amber-200">{falta > 0 ? formatCOP(falta) : "¡Nada! 🎉"}</div>
      </div>
      <div className="rounded-xl bg-black/20 p-2">
        Por día<div className="text-sm font-bold text-white">{falta > 0 && restantes > 0 ? formatCOP(falta / restantes) : "—"}</div>
      </div>
    </div>
  );
}

/** Link para las colaboradoras: solo muestra porcentajes. */
function LinkColaboradoras({ meta, onToken }: { meta: MetaEspecial; onToken: (t: string) => void }) {
  const [creando, setCreando] = useState(false);
  const url = meta.token && typeof window !== "undefined" ? `${window.location.origin}/m/${meta.token}` : "";

  async function generar() {
    if (meta.token && !(await confirmar("¿Cambiar el link?", "El link anterior dejará de funcionar y tendrás que enviar el nuevo.", "Sí, cambiar"))) return;
    setCreando(true);
    try {
      onToken(await generarLinkMeta(meta.id));
      avisar("Link listo 🎁");
    } catch (e) {
      avisarError(`No se pudo crear el link (${errorTexto(e)})`);
    } finally {
      setCreando(false);
    }
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      avisar("Link copiado");
    } catch {
      avisarError("No se pudo copiar");
    }
  }
  const textoWA = `🎄 ¡Así vamos con la meta de diciembre! Mira nuestro avance aquí: ${url}`;

  return (
    <Card>
      <div className="mb-1 flex items-center gap-2 font-semibold text-stone-800">
        <Link2 className="h-5 w-5 text-rose-500" /> Link para las colaboradoras
      </div>
      <p className="mb-3 text-xs text-stone-500">Ellas ven la página navideña con los porcentajes y los mensajes, sin ningún valor en plata.</p>
      {meta.token ? (
        <div className="space-y-2">
          <div className="truncate rounded-xl bg-stone-50 px-3 py-2 font-mono text-xs text-stone-600">{url}</div>
          <div className="flex flex-wrap gap-2">
            <Boton onClick={copiar}><Copy className="h-4 w-4" /> Copiar</Boton>
            <a href={`https://wa.me/?text=${encodeURIComponent(textoWA)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600 active:scale-[0.97]">
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-amber-50">
              <ExternalLink className="h-4 w-4" /> Ver como colaboradora
            </a>
            <Boton variant="ghost" onClick={generar} disabled={creando}><RefreshCw className="h-4 w-4" /> Cambiar link</Boton>
          </div>
        </div>
      ) : (
        <Boton onClick={generar} disabled={creando}>
          <Link2 className="h-4 w-4" /> {creando ? "Creando…" : "Generar link"}
        </Boton>
      )}
    </Card>
  );
}
