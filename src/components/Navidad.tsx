"use client";
// ─── Escena de Navidad para la Meta de diciembre: nieve, luces, Santa en su trineo
// y barras de bastón de caramelo. Todo con CSS (transform/opacity): liviano. ───
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Mensaje } from "@/lib/metaCalc";
import { sonar, cebarAudio } from "@/lib/sonidos";

/* Posiciones "aleatorias" pero fijas (iguales en servidor y navegador) */
const pseudo = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
/** Dos decimales: así el servidor y el navegador escriben exactamente el mismo estilo. */
const red = (v: number) => Math.round(v * 100) / 100;
// Profundidad: los copos grandes están "cerca" (caen más rápido y se ven más); los chicos, lejos
const COPOS = Array.from({ length: 38 }, (_, i) => {
  const cerca = pseudo(i, 2);
  return {
    left: red(pseudo(i, 1) * 100),
    size: red(8 + cerca * 15),
    dur: red(18 - cerca * 9 + pseudo(i, 3) * 3),
    delay: red(-pseudo(i, 4) * 20),
    vaiven: red(2.2 + pseudo(i, 10) * 2.4),
    op: red(0.35 + cerca * 0.55),
    char: i % 3 === 0 ? "❄" : "•",
  };
});
const ESTRELLAS = Array.from({ length: 22 }, (_, i) => ({ left: red(pseudo(i, 6) * 100), top: red(pseudo(i, 7) * 38), delay: red(pseudo(i, 8) * 3), size: red(2 + pseudo(i, 9) * 3) }));
const FOCOS = ["#ef4444", "#22c55e", "#facc15", "#3b82f6", "#ec4899"];

export function EscenaNavidad({ children, completo = false }: { children: ReactNode; completo?: boolean }) {
  return (
    <div className={`nav-fondo relative overflow-hidden ${completo ? "min-h-dvh" : "rounded-[2rem]"}`} style={{ ["--caida" as string]: completo ? "110vh" : "1800px" }}>
      {/* Aurora, cielo estrellado y una estrella fugaz */}
      <span className="nav-aurora nav-aurora-1" aria-hidden />
      <span className="nav-aurora nav-aurora-2" aria-hidden />
      <span className="nav-fugaz" aria-hidden />
      {ESTRELLAS.map((e, i) => (
        <span key={i} className="nav-estrella" style={{ left: `${e.left}%`, top: `${e.top}%`, width: e.size, height: e.size, animationDelay: `-${e.delay}s` }} />
      ))}
      <span className="nav-luna">🌙</span>

      {/* Luces de colores */}
      <div className="nav-luces">
        {Array.from({ length: 28 }, (_, i) => (
          <span key={i} className="nav-foco" style={{ background: FOCOS[i % FOCOS.length], color: FOCOS[i % FOCOS.length], animationDelay: `-${red((i % 5) * 0.36)}s, -${red((i % 7) * 0.6)}s` }} />
        ))}
      </div>

      {/* Santa llegando en su trineo */}
      <div className="nav-trineo" aria-hidden>
        <div className="nav-trineo-vuelo">
          <span className="nav-jojo">¡Jo, jo, jo!</span>
          <span className="nav-reno text-3xl sm:text-4xl">🦌</span>
          <span className="nav-reno text-3xl sm:text-4xl">🦌</span>
          <span className="relative text-4xl sm:text-5xl">
            🛷<span className="nav-santa text-3xl sm:text-4xl">🎅</span>
          </span>
          {[0, 0.3, 0.6].map((d) => (
            <span key={d} className="nav-chispa" style={{ animationDelay: `-${d}s` }}>✨</span>
          ))}
        </div>
      </div>

      {/* Nieve */}
      {COPOS.map((c, i) => (
        <span
          key={i}
          className="nav-copo"
          style={{ left: `${c.left}%`, fontSize: c.size, opacity: c.op, animationDuration: `${c.dur}s, ${c.vaiven}s`, animationDelay: `${c.delay}s, ${red(c.delay / 3)}s` }}
        >
          {c.char}
        </span>
      ))}

      {/* Piso nevado con arbolitos */}
      <div className="nav-piso" aria-hidden>
        <span className="nav-arbol" style={{ left: "3%", fontSize: 54 }}>🎄</span>
        <span className="nav-arbol" style={{ left: "13%", fontSize: 36, animationDelay: "0.6s" }}>🎄</span>
        <span className="nav-arbol" style={{ right: "4%", fontSize: 58, animationDelay: "0.3s" }}>🎄</span>
        <span className="nav-arbol" style={{ right: "15%", fontSize: 32, animationDelay: "0.9s" }}>⛄</span>
        <span className="nav-arbol" style={{ left: "45%", fontSize: 30, animationDelay: "1.2s" }}>🎁</span>
      </div>

      <div className="relative z-10">{children}</div>
    </div>
  );
}

/** Porcentaje que "cuenta" hasta su valor. */
function useContador(valor: number, retraso = 0) {
  const [v, setV] = useState(0);
  const desde = useRef(0);
  useEffect(() => {
    let raf = 0;
    const ini = desde.current;
    const t = window.setTimeout(() => {
      const t0 = performance.now();
      const paso = (ahora: number) => {
        const p = Math.min(1, Math.max(0, (ahora - t0) / 2200)); // al mismo ritmo que la barra
        const e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
        const x = ini + (valor - ini) * e;
        setV(x);
        desde.current = x;
        if (p < 1) raf = requestAnimationFrame(paso);
      };
      raf = requestAnimationFrame(paso);
    }, retraso);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [valor, retraso]);
  return v;
}

const TONO: Record<Mensaje["tono"], string> = {
  logrado: "bg-emerald-400/20 ring-emerald-300/60 text-emerald-50",
  bien: "bg-sky-400/15 ring-sky-300/50 text-sky-50",
  alerta: "bg-amber-400/20 ring-amber-300/60 text-amber-50",
  inicio: "bg-white/10 ring-white/30 text-white",
  fin: "bg-white/10 ring-white/30 text-white",
};

export function BarraMeta({
  emoji,
  titulo,
  premio,
  pct,
  mensaje,
  retraso = 0,
  extra,
  sinNumeros = false,
}: {
  sinNumeros?: boolean;
  emoji: string;
  titulo: string;
  premio: string;
  pct: number;
  mensaje: Mensaje;
  retraso?: number;
  extra?: ReactNode;
}) {
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setAncho(Math.min(100, Math.max(0, pct))), 250 + retraso);
    return () => clearTimeout(t);
  }, [pct, retraso]);
  const mostrado = useContador(pct, 250 + retraso);
  const logrado = pct >= 100;

  return (
    <div className={`nav-tarjeta rounded-3xl p-5 sm:p-6 ${logrado ? "nav-tarjeta-logro" : ""}`} style={{ animationDelay: `${retraso}ms` }}>
      <div className="flex items-start gap-3">
        <span className="nav-emoji text-4xl sm:text-5xl">{emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-200/90">{titulo}</div>
          <div className="text-lg font-extrabold leading-tight text-white sm:text-2xl">{premio}</div>
        </div>
        {!sinNumeros && (
          <div className="text-right">
            <div className="nav-pct text-4xl font-black tabular-nums sm:text-6xl">{mostrado.toFixed(mostrado >= 100 ? 0 : 1)}%</div>
          </div>
        )}
      </div>

      <div className="relative mt-5">
        <div className="nav-pista relative h-8 overflow-hidden rounded-full sm:h-10">
          <div className="nav-relleno rounded-full" style={{ transform: `translateX(${ancho - 100}%)` }}>
            <span className="nav-rayas" />
            <span className="nav-brillo" />
            <span className="nav-destello" />
            {!logrado && <span className="nav-punta" />}
          </div>
          {[25, 50, 75].map((m) => (
            <span key={m} className={`absolute top-0 h-full w-px ${pct >= m ? "bg-white/60" : "bg-white/25"}`} style={{ left: `${m}%` }} />
          ))}
        </div>
        <span className={`absolute -top-3 text-3xl transition-all duration-700 sm:text-4xl ${logrado ? "nav-regalo-abierto" : "nav-regalo"}`} style={{ right: -6 }}>
          {logrado ? "🎉" : "🎁"}
        </span>
        {sinNumeros ? (
          <div className="mt-1.5 flex justify-between px-1 text-[11px] font-semibold text-white/60">
            <span>Inicio</span>
            <span>🎁 Meta</span>
          </div>
        ) : (
          <div className="mt-1.5 flex justify-between px-1 text-[10px] font-semibold text-white/50">
            <span>0%</span>
            <span>25%</span>
            <span>50%</span>
            <span>75%</span>
            <span>100%</span>
          </div>
        )}
      </div>

      <div key={mensaje.titulo} style={{ animationDelay: `${350 + retraso}ms` }} className={`nav-mensaje mt-4 rounded-2xl p-3 ring-1 ring-inset ${TONO[mensaje.tono]}`}>
        <div className="font-extrabold">{mensaje.titulo}</div>
        <div className="mt-0.5 text-sm opacity-90">{mensaje.texto}</div>
      </div>
      {extra}
    </div>
  );
}

/** Lluvia de confeti navideño (solo CSS) cuando se cumple una meta. */
export function ConfetiNavidad() {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-hidden>
      {Array.from({ length: 40 }, (_, i) => (
        <span
          key={i}
          className="nav-confeti"
          style={{
            left: `${red(pseudo(i, 11) * 100)}%`,
            background: ["#ef4444", "#22c55e", "#facc15", "#fff", "#f472b6"][i % 5],
            animationDelay: `${red(pseudo(i, 12) * 4)}s, -${red(pseudo(i, 14) * 2)}s`,
            animationDuration: `${red(3.5 + pseudo(i, 13) * 3)}s, ${red(0.8 + pseudo(i, 15) * 0.8)}s`,
          }}
        />
      ))}
    </div>
  );
}

/** Botón de música navideña (los navegadores exigen un toque para sonar). */
export function BotonMusica({ className = "" }: { className?: string }) {
  return (
    <button
      onClick={() => {
        cebarAudio();
        sonar("navidad");
      }}
      className={`rounded-full bg-white/15 px-4 py-2 text-sm font-bold text-white ring-1 ring-white/30 transition hover:bg-white/25 active:scale-95 ${className}`}
    >
      🔔 Jingle
    </button>
  );
}
