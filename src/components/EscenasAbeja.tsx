"use client";
// ─── Escenas de la abejita: bienvenida, despedida y celebraciones (con sonido) ───
// Movimiento con CSS (offset-path / transform / opacity) y Web Animations: lo mueve la GPU.
// Nada corre en segundo plano: cada escena se monta, se anima y se desmonta.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useStore } from "@/lib/store";
import { hoyISO } from "@/lib/calc";
import { formatCOP } from "@/lib/format";
import { sonar, cebarAudio, sonidosActivos, setSonidosActivos, type Sonido } from "@/lib/sonidos";
import { Abeja } from "@/components/Abeja";

const primerNombre = (t: string) => t.trim().split(/\s+/)[0] ?? "";
const pocoMovimiento = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const soportaRuta = () => typeof CSS !== "undefined" && CSS.supports?.("offset-path", "path('M 0 0 L 10 10')");

/** Centro del logo visible (barra lateral en PC o encabezado en celular). */
function centroLogo(): { x: number; y: number; el: HTMLElement | null } {
  for (const id of ["logo-abeja-pc", "logo-abeja-cel"]) {
    const el = document.getElementById(id);
    if (el && el.offsetParent !== null) {
      const r = el.getBoundingClientRect();
      if (r.width) return { x: r.left + r.width / 2, y: r.top + r.height / 2, el };
    }
  }
  return { x: 40, y: 40, el: null };
}

/** Pulso del logo cuando la abejita "entra" en él. */
function latirLogo(el: HTMLElement | null) {
  if (!el) return;
  el.classList.remove("logo-latido");
  void el.offsetWidth;
  el.classList.add("logo-latido");
  window.setTimeout(() => el.classList.remove("logo-latido"), 900);
}

/* ---------------- Piezas visuales ---------------- */
function Panal() {
  const celdas = [
    { l: "8%", t: "14%", s: 46, d: "0s" },
    { l: "82%", t: "10%", s: 34, d: "1.2s" },
    { l: "88%", t: "62%", s: 52, d: "0.6s" },
    { l: "12%", t: "72%", s: 38, d: "1.8s" },
    { l: "50%", t: "86%", s: 30, d: "0.9s" },
    { l: "64%", t: "22%", s: 24, d: "2.2s" },
    { l: "30%", t: "8%", s: 20, d: "1.5s" },
  ];
  return (
    <>
      <span className="escena-rayos" />
      {celdas.map((c, i) => (
        <span key={i} className="escena-hex" style={{ left: c.l, top: c.t, width: c.s, height: c.s * 1.1, animationDelay: c.d }} />
      ))}
    </>
  );
}

/** Texto que aparece letra por letra, con degradado ámbar → rosa. */
function Letras({ texto, retraso = 0, className = "" }: { texto: string; retraso?: number; className?: string }) {
  const letras = [...texto];
  const color = (i: number) => {
    const t = letras.length > 1 ? i / (letras.length - 1) : 0;
    const a = [245, 158, 11], b = [244, 63, 94];
    return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * t)).join(",")})`;
  };
  return (
    <span className={className} aria-label={texto}>
      {letras.map((ch, i) => (
        <span key={i} aria-hidden className="letra" style={{ animationDelay: `${retraso + i * 0.04}s`, color: color(i) }}>
          {ch === " " ? " " : ch}
        </span>
      ))}
    </span>
  );
}

/** Estallido de partículas desde el centro de un elemento. */
function Estallido({ cantidad = 14, radio = 170 }: { cantidad?: number; radio?: number }) {
  const ps = useMemo(
    () =>
      Array.from({ length: cantidad }, (_, i) => {
        const ang = (i / cantidad) * Math.PI * 2 + (i % 2) * 0.25;
        const r = radio * (0.65 + ((i * 37) % 10) / 25);
        return { dx: Math.cos(ang) * r, dy: Math.sin(ang) * r, e: ["✨", "🍯", "💛", "⭐", "✨", "🌼"][i % 6], d: (i % 4) * 0.03 };
      }),
    [cantidad, radio],
  );
  return (
    <span className="pointer-events-none absolute left-1/2 top-1/2">
      <span className="escena-anillo" />
      <span className="escena-anillo" style={{ animationDelay: "0.12s" }} />
      {ps.map((p, i) => (
        <span key={i} className="escena-particula" style={{ "--dx": `${p.dx}px`, "--dy": `${p.dy}px`, animationDelay: `${p.d}s` } as CSSProperties}>
          {p.e}
        </span>
      ))}
    </span>
  );
}

/* ---------------- Bienvenida ---------------- */
function rutaEntrada(W: number, H: number) {
  const p = (x: number, y: number) => `${Math.round(x)} ${Math.round(y)}`;
  return `M ${p(-140, H * 0.95)} C ${p(W * 0.12, H * 1.02)} ${p(W * 0.05, H * 0.22)} ${p(W * 0.3, H * 0.16)} S ${p(W * 0.68, H * 0.68)} ${p(W * 0.82, H * 0.42)} S ${p(W * 0.82, H * 0.05)} ${p(W * 0.6, H * 0.13)} S ${p(W * 0.36, H * 0.5)} ${p(W * 0.5, H * 0.38)}`;
}

const T_VUELO = 2300; // llega al centro
const T_SALIR = 4500; // empieza a irse al logo
const T_FIN = 5300;

export function IntroAbeja() {
  const cargado = useStore((s) => s.cargado);
  const miNombre = useStore((s) => s.miNombre);
  const negocios = useStore((s) => s.negocios);
  const negocioId = useStore((s) => s.negocioActivoId);
  const [fase, setFase] = useState<"oculto" | "vuelo" | "llego" | "sale">("oculto");
  const [guino, setGuino] = useState(false);
  const [dim, setDim] = useState({ W: 1200, H: 800 });
  const [iris, setIris] = useState({ x: 40, y: 40 });
  const abejaRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);

  const irse = () => {
    timers.current.forEach(clearTimeout);
    const { x, y, el } = centroLogo();
    setIris({ x, y });
    setFase("sale");
    sonar("whoosh");
    const b = abejaRef.current;
    if (b) {
      const r = b.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      b.animate(
        [
          { transform: "translate(0,0) rotate(0deg) scale(1)" },
          { transform: `translate(${dx * 0.15}px, ${dy * 0.15 + 30}px) rotate(12deg) scale(1.05)`, offset: 0.25 },
          { transform: `translate(${dx}px, ${dy}px) rotate(-25deg) scale(0.22)` },
        ],
        { duration: 750, easing: "cubic-bezier(0.55, 0, 0.3, 1)", fill: "forwards" },
      );
    }
    timers.current = [
      window.setTimeout(() => {
        latirLogo(el);
        sonar("pop");
      }, 720),
      window.setTimeout(() => setFase("oculto"), T_FIN - T_SALIR),
    ];
  };

  useEffect(() => {
    if (!cargado) return;
    try {
      if (sessionStorage.getItem("cb-intro") === "1") return;
      sessionStorage.setItem("cb-intro", "1");
    } catch {}
    if (pocoMovimiento()) return;
    setDim({ W: window.innerWidth, H: window.innerHeight });
    setFase("vuelo");
    sonar("entrada");
    const t = timers.current;
    t.push(window.setTimeout(() => setFase("llego"), T_VUELO));
    t.push(
      window.setTimeout(() => {
        setGuino(true);
        sonar("guino");
      }, T_VUELO + 450),
    );
    t.push(window.setTimeout(() => irse(), T_SALIR));
    return () => t.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargado]);

  if (fase === "oculto") return null;
  const nombre = primerNombre(miNombre);
  const negocio = negocios.find((n) => n.id === negocioId)?.nombre ?? "";
  const ruta = rutaEntrada(dim.W, dim.H);
  const conRuta = soportaRuta();

  return (
    <div
      className={`escena-fondo ${fase === "sale" ? "escena-iris" : ""}`}
      style={{ "--x": `${iris.x}px`, "--y": `${iris.y}px` } as CSSProperties}
      onClick={() => fase !== "sale" && irse()}
    >
      <Panal />

      {/* Estela de miel que sigue el vuelo */}
      {conRuta && (
        <svg className={`pointer-events-none absolute inset-0 ${fase !== "vuelo" ? "escena-estela-fuera" : ""}`} width={dim.W} height={dim.H} aria-hidden>
          <defs>
            <mask id="mascara-estela">
              <path d={ruta} pathLength={1} className="escena-trazo" stroke="white" strokeWidth="18" fill="none" strokeLinecap="round" />
            </mask>
          </defs>
          <path d={ruta} stroke="#f59e0b" strokeWidth="3.5" strokeDasharray="1 13" strokeLinecap="round" fill="none" mask="url(#mascara-estela)" opacity="0.7" />
        </svg>
      )}

      {fase === "vuelo" ? (
        conRuta ? (
          <div className="intro-ruta" style={{ offsetPath: `path('${ruta}')` } as CSSProperties}>
            <div className="intro-inclinar">
              <Abeja size={150} />
            </div>
          </div>
        ) : (
          <div className="intro-vuelo">
            <Abeja size={150} />
          </div>
        )
      ) : (
        <div className="intro-centro">
          <div ref={abejaRef}>
            <div className={fase === "llego" ? "intro-rebote" : ""}>
              <div className="abeja-flotar">
                <Abeja size={150} guino={guino} />
              </div>
            </div>
          </div>
          {fase === "llego" && <Estallido />}
        </div>
      )}

      {fase !== "vuelo" && (
        <div className={`escena-texto ${fase === "sale" ? "escena-texto-sale" : ""}`}>
          <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
            <Letras texto={`¡Hola${nombre ? `, ${nombre}` : ""}!`} retraso={0.1} />
          </h1>
          {negocio && <p className="escena-sub mt-3 text-lg font-bold text-stone-700 sm:text-xl" style={{ animationDelay: "0.55s" }}>{negocio}</p>}
          <p className="escena-sub mt-1 text-sm text-stone-500" style={{ animationDelay: "0.75s" }}>
            Que tengas un día de muchas ventas 🍯
          </p>
        </div>
      )}
      {fase !== "sale" && <span className="escena-saltar">Toca para continuar</span>}
    </div>
  );
}

/* ---------------- Despedida ---------------- */
/** Duración de la despedida (para esperar antes de cerrar sesión). */
export const DURACION_DESPEDIDA = 3000;

export function DespedidaAbeja() {
  const miNombre = useStore((s) => s.miNombre);
  const [guino, setGuino] = useState(false);
  const [saluda, setSaluda] = useState(false);
  const abejaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const b = abejaRef.current;
    const timers: number[] = [];
    sonar("whoosh");
    if (b) {
      // Sale del logo y vuela al centro
      const { x, y } = centroLogo();
      const r = b.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      b.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(0.22) rotate(-30deg)`, opacity: 0.4 },
          { transform: "translate(0, -30px) scale(1.12) rotate(8deg)", opacity: 1, offset: 0.75 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 650, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" },
      );
    }
    timers.push(
      window.setTimeout(() => {
        setSaluda(true);
        sonar("salida");
      }, 650),
    );
    timers.push(
      window.setTimeout(() => {
        setGuino(true);
        sonar("guino");
      }, 1300),
    );
    timers.push(
      window.setTimeout(() => {
        setSaluda(false);
        sonar("whoosh");
        b?.animate(
          [
            { transform: "none" },
            { transform: "translate(-6vw, 6vh) rotate(14deg) scale(1.05)", offset: 0.2 },
            { transform: "translate(10vw, -4vh) rotate(-10deg) scale(0.9)", offset: 0.45 },
            { transform: "translate(4vw, -22vh) rotate(20deg) scale(0.75)", offset: 0.65 },
            { transform: "translate(75vw, -80vh) rotate(-30deg) scale(0.35)" },
          ],
          { duration: 900, easing: "cubic-bezier(0.5, 0, 0.6, 1)", fill: "forwards" },
        );
      }, 1950),
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  const nombre = primerNombre(miNombre);
  return (
    <div className="escena-fondo despedida-fondo">
      <Panal />
      <div className="intro-centro">
        <div ref={abejaRef}>
          <div className={saluda ? "despedida-saludo" : ""}>
            <div className="abeja-flotar">
              <Abeja size={150} guino={guino} />
            </div>
          </div>
        </div>
        {saluda && <span className="despedida-mano">👋</span>}
      </div>
      <div className="escena-texto">
        <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
          <Letras texto={`¡Hasta pronto${nombre ? `, ${nombre}` : ""}!`} retraso={0.5} />
        </h1>
        <p className="escena-sub mt-3 text-sm text-stone-500" style={{ animationDelay: "1.1s" }}>
          Gracias por tu trabajo de hoy 💛
        </p>
      </div>
    </div>
  );
}

/* ---------------- Celebraciones ---------------- */
export type TipoCelebracion = "meta" | "media-meta" | "record" | "ventas" | "pagado" | "entregado";
interface Celebracion {
  tipo: TipoCelebracion;
  titulo: string;
  mensaje: string;
  emoji: string;
}

/** Lanza una celebración desde cualquier parte de la app. */
export function celebrar(c: Celebracion) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<Celebracion>("cb-celebrar", { detail: c }));
}

const GRANDE: TipoCelebracion[] = ["meta", "record", "ventas"];
const SONIDO: Record<TipoCelebracion, Sonido> = {
  meta: "meta",
  "media-meta": "logro",
  record: "meta",
  ventas: "logro",
  pagado: "moneda",
  entregado: "moneda",
};

function confeti(canvas: HTMLCanvasElement, cantidad: number, duracion: number, lluvia: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);
  const colores = ["#f59e0b", "#f97316", "#fbbf24", "#fb7185", "#34d399", "#fde68a", "#a78bfa", "#38bdf8"];
  const ps = Array.from({ length: cantidad }, (_, i) => {
    const deArriba = lluvia && i % 3 === 0;
    const desdeIzq = i % 2 === 0;
    return {
      x: deArriba ? Math.random() * W : desdeIzq ? -10 : W + 10,
      y: deArriba ? -20 - Math.random() * H * 0.4 : H * (0.55 + Math.random() * 0.3),
      vx: deArriba ? (Math.random() - 0.5) * 2 : (desdeIzq ? 1 : -1) * (4 + Math.random() * 7),
      vy: deArriba ? 2 + Math.random() * 3 : -(9 + Math.random() * 9),
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      w: 6 + Math.random() * 6,
      h: 9 + Math.random() * 8,
      c: colores[i % colores.length],
      circulo: i % 5 === 0,
    };
  });
  const t0 = performance.now();
  let raf = 0;
  const paso = (t: number) => {
    const p = (t - t0) / duracion;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = p > 0.75 ? Math.max(0, (1 - p) * 4) : 1;
    for (const q of ps) {
      q.vy += 0.3;
      q.vx *= 0.99;
      q.x += q.vx + Math.sin((t - t0) / 300 + q.r) * 0.4;
      q.y += q.vy;
      q.r += q.vr;
      ctx.fillStyle = q.c;
      if (q.circulo) {
        ctx.beginPath();
        ctx.arc(q.x, q.y, q.w / 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.r);
        ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h * Math.abs(Math.cos(q.r * 2)));
        ctx.restore();
      }
    }
    if (p < 1) raf = requestAnimationFrame(paso);
    else ctx.clearRect(0, 0, W, H);
  };
  raf = requestAnimationFrame(paso);
  return () => cancelAnimationFrame(raf);
}

export function Celebraciones() {
  const [actual, setActual] = useState<Celebracion | null>(null);
  const cola = useRef<Celebracion[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);

  // Desbloquea el audio con el primer toque
  useEffect(() => {
    const f = () => cebarAudio();
    window.addEventListener("pointerdown", f, { once: true });
    window.addEventListener("keydown", f, { once: true });
    return () => {
      window.removeEventListener("pointerdown", f);
      window.removeEventListener("keydown", f);
    };
  }, []);

  useEffect(() => {
    const f = (e: Event) => {
      const c = (e as CustomEvent<Celebracion>).detail;
      if (!c) return;
      cola.current.push(c);
      setActual((a) => a ?? cola.current.shift() ?? null);
    };
    window.addEventListener("cb-celebrar", f);
    return () => window.removeEventListener("cb-celebrar", f);
  }, []);

  useEffect(() => {
    if (!actual) return;
    const grande = GRANDE.includes(actual.tipo);
    sonar(SONIDO[actual.tipo]);
    const extra = grande ? window.setTimeout(() => sonar("brillo"), 700) : 0;
    const dur = grande ? 4600 : 2700;
    let parar = () => {};
    if (canvas.current && !pocoMovimiento()) parar = confeti(canvas.current, grande ? 190 : 60, grande ? 3600 : 2000, grande);
    const t = window.setTimeout(() => setActual(cola.current.shift() ?? null), dur);
    return () => {
      clearTimeout(t);
      clearTimeout(extra);
      parar();
    };
  }, [actual]);

  if (!actual) return null;
  const grande = GRANDE.includes(actual.tipo);
  const cerrar = () => setActual(cola.current.shift() ?? null);

  if (grande) {
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center px-4" onClick={cerrar}>
        <div className="celebra-velo absolute inset-0" />
        <span className="escena-rayos celebra-rayos" />
        <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" />
        <div key={actual.titulo} className="celebra-tarjeta relative w-full max-w-sm rounded-[2rem] border border-amber-200 bg-white/95 px-6 pb-6 pt-14 text-center shadow-[0_30px_80px_-20px_rgba(154,52,18,0.55)] backdrop-blur">
          <div className="celebra-abeja-grande absolute -top-14 left-1/2">
            <div className="abeja-flotar">
              <Abeja size={110} guino />
            </div>
          </div>
          <div className="celebra-emoji text-6xl">{actual.emoji}</div>
          <h2 className="mt-2 text-2xl font-black leading-tight sm:text-3xl">
            <Letras texto={actual.titulo} retraso={0.35} />
          </h2>
          <p className="escena-sub mt-2 text-sm text-stone-600" style={{ animationDelay: "0.9s" }}>
            {actual.mensaje}
          </p>
          <Estallido cantidad={16} radio={220} />
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-[90]">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div className="celebra-caja" key={actual.titulo + actual.mensaje}>
        <div
          className="pointer-events-auto relative flex items-center gap-3 rounded-3xl border border-amber-200 bg-white/95 px-4 py-3 shadow-[0_20px_50px_-15px_rgba(154,52,18,0.45)] backdrop-blur"
          onClick={cerrar}
        >
          <div className="celebra-abeja shrink-0">
            <div className="abeja-flotar">
              <Abeja size={58} guino />
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-base font-extrabold text-stone-800">
              {actual.emoji} {actual.titulo}
            </div>
            <div className="text-sm text-stone-500">{actual.mensaje}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Vigilante de logros (metas, ventas del día, récords) ---------------- */
const HITOS_VENTAS = [10, 20, 30, 50, 75, 100, 150];

function leer(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function guardar(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {}
}

export function VigilanteLogros() {
  const cargado = useStore((s) => s.cargado);
  const negocioId = useStore((s) => s.negocioActivoId);
  const ventas = useStore((s) => s.ventas);
  const metas = useStore((s) => s.metas);
  const iniciado = useRef("");

  useEffect(() => {
    if (!cargado || !negocioId) return;
    const hoy = hoyISO();
    const mes = hoy.slice(0, 7);
    const sesion = `${negocioId}-${hoy}`;
    const primera = iniciado.current !== sesion; // primera revisión: no celebrar lo que ya pasó (salvo la meta)
    iniciado.current = sesion;

    const delNegocio = ventas.filter((v) => v.negocioId === negocioId);
    const deHoy = delNegocio.filter((v) => v.fecha === hoy);
    const totalHoy = deHoy.reduce((s, v) => s + v.monto, 0);
    const pend: Celebracion[] = [];

    // 1) Muchas ventas hoy
    const kV = `cb-logro-${negocioId}-${hoy}-ventas`;
    const hito = [...HITOS_VENTAS].reverse().find((h) => deHoy.length >= h) ?? 0;
    if (hito > Number(leer(kV) ?? 0)) {
      guardar(kV, String(hito));
      if (!primera) pend.push({ tipo: "ventas", emoji: "🔥", titulo: `¡${hito} ventas hoy!`, mensaje: "¡Qué día tan bueno! Sigan así 🐝" });
    }

    // 2) Meta del mes (y la mitad)
    const [a, m] = mes.split("-").map(Number);
    const meta = metas.find((x) => x.negocioId === negocioId && x.anio === a && x.mes === m);
    if (meta && meta.montoMeta > 0) {
      const totalMes = delNegocio.filter((v) => v.fecha.startsWith(mes)).reduce((s, v) => s + v.monto, 0);
      const kM = `cb-logro-${negocioId}-${mes}-meta`;
      const kH = `cb-logro-${negocioId}-${mes}-media`;
      if (totalMes >= meta.montoMeta && !leer(kM)) {
        guardar(kM, "1");
        guardar(kH, "1");
        pend.push({ tipo: "meta", emoji: "🏆", titulo: "¡Cumplimos la meta del mes!", mensaje: `Llegamos a ${formatCOP(meta.montoMeta)}. ¡Felicitaciones a todo el equipo!` });
      } else if (totalMes >= meta.montoMeta / 2 && !leer(kH)) {
        guardar(kH, "1");
        if (!primera) pend.push({ tipo: "media-meta", emoji: "🎯", titulo: "¡Vamos por la mitad de la meta!", mensaje: "Ya llevamos el 50% del mes. ¡A seguir!" });
      }
    }

    // 3) Récord de ventas en un día (con suficiente historial cargado)
    const porDia = new Map<string, number>();
    for (const v of delNegocio) if (v.fecha < hoy) porDia.set(v.fecha, (porDia.get(v.fecha) ?? 0) + v.monto);
    const kR = `cb-logro-${negocioId}-${hoy}-record`;
    if (porDia.size >= 20 && totalHoy > Math.max(...porDia.values()) && !leer(kR)) {
      guardar(kR, "1");
      pend.push({ tipo: "record", emoji: "🚀", titulo: "¡Nuevo récord de ventas!", mensaje: `Hoy van ${formatCOP(totalHoy)}: el mejor día registrado.` });
    }

    if (document.visibilityState === "visible") pend.forEach(celebrar);
  }, [cargado, negocioId, ventas, metas]);

  return null;
}

/* ---------------- Botón de sonido ---------------- */
export function BotonSonido({ className = "" }: { className?: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const f = () => setOn(sonidosActivos());
    f();
    window.addEventListener("cb-sonidos", f);
    return () => window.removeEventListener("cb-sonidos", f);
  }, []);
  return (
    <button
      onClick={() => {
        setSonidosActivos(!on);
        if (!on) sonar("brillo");
      }}
      className={className}
    >
      {on ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />} Sonidos: {on ? "activados" : "apagados"}
    </button>
  );
}
