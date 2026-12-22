"use client";
import { useId } from "react";

/** La abejita del almacén (SVG animado con CSS: alas que aletean y guiño). */
export function Abeja({ size = 120, guino = false, className = "" }: { size?: number; guino?: boolean; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      viewBox="0 0 130 100"
      width={size}
      height={(size * 100) / 130}
      className={`${guino ? "abeja-guinar" : ""} ${className}`}
      aria-hidden
      style={{ overflow: "visible" }}
    >
      <defs>
        <radialGradient id={`cuerpo-${id}`} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="60%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </radialGradient>
        <radialGradient id={`cabeza-${id}`} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="100%" stopColor="#fbbf24" />
        </radialGradient>
        <clipPath id={`clip-${id}`}>
          <ellipse cx="58" cy="60" rx="34" ry="25" />
        </clipPath>
      </defs>

      {/* Alas */}
      <g opacity="0.85">
        <ellipse className="abeja-ala" cx="50" cy="26" rx="15" ry="24" fill="#f0f9ff" stroke="#7dd3fc" strokeWidth="1.5" />
        <ellipse className="abeja-ala abeja-ala-2" cx="68" cy="24" rx="15" ry="25" fill="#f0f9ff" stroke="#7dd3fc" strokeWidth="1.5" />
      </g>

      {/* Paticas colgando */}
      <g className="abeja-patas" stroke="#78350f" strokeWidth="2.6" fill="none" strokeLinecap="round">
        <path d="M46 82 Q45 90 41 93" />
        <path d="M59 84 Q59 92 55 96" />
        <path d="M72 82 Q73 90 69 94" />
      </g>

      <g className="abeja-cuerpo">
      {/* Aguijón */}
      <path d="M26 56 L12 60 L26 65 Z" fill="#78350f" />

      {/* Cuerpo con rayas */}
      <ellipse cx="58" cy="60" rx="34" ry="25" fill={`url(#cuerpo-${id})`} />
      <g clipPath={`url(#clip-${id})`} fill="#78350f">
        <rect x="40" y="30" width="9" height="60" rx="3" />
        <rect x="58" y="30" width="9" height="60" rx="3" />
      </g>
      <ellipse cx="50" cy="48" rx="12" ry="5" fill="#fff" opacity="0.35" />
      </g>

      {/* Antenas */}
      <g className="abeja-antena">
        <path d="M92 40 Q90 22 80 16" stroke="#78350f" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <circle cx="80" cy="16" r="3.5" fill="#78350f" />
      </g>
      <g className="abeja-antena abeja-antena-2">
        <path d="M100 40 Q106 22 116 18" stroke="#78350f" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <circle cx="116" cy="18" r="3.5" fill="#78350f" />
      </g>

      {/* Cabeza */}
      <circle cx="96" cy="56" r="21" fill={`url(#cabeza-${id})`} />
      {/* Cachetes */}
      <circle cx="86" cy="64" r="4" fill="#fb7185" opacity="0.45" />
      <circle cx="109" cy="64" r="4" fill="#fb7185" opacity="0.45" />
      {/* Ojos (parpadean de vez en cuando) */}
      <g className="abeja-ojos">
      <g>
        <circle cx="90" cy="52" r="4.6" fill="#292524" />
        <circle cx="91.6" cy="50.4" r="1.6" fill="#fff" />
      </g>
      <g className="abeja-ojo-guino">
        <circle cx="104" cy="52" r="4.6" fill="#292524" />
        <circle cx="105.6" cy="50.4" r="1.6" fill="#fff" />
      </g>
      </g>
      {/* Sonrisa */}
      <path d="M90 63 Q97 70 104 63" stroke="#78350f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Pantalla de carga: la abejita va y viene mientras llegan los datos. */
export function CargandoAbeja({ texto }: { texto: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="carga-orbita">
        <div className="carga-x">
          <div className="carga-y">
            <div className="carga-cara">
              <Abeja size={64} />
            </div>
          </div>
        </div>
      </div>
      <div className="flex gap-2" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="carga-punto" style={{ animationDelay: `${(i * -0.14).toFixed(2)}s` }} />
        ))}
      </div>
      <div className="mt-2 text-sm font-medium text-stone-500">{texto}</div>
    </div>
  );
}

const CELDAS = [
  { l: "7%", t: "12%", s: 58, d: 0 },
  { l: "84%", t: "9%", s: 40, d: 1.2 },
  { l: "88%", t: "64%", s: 66, d: 2.6 },
  { l: "10%", t: "74%", s: 46, d: 3.8 },
  { l: "48%", t: "90%", s: 34, d: 0.9 },
  { l: "68%", t: "20%", s: 26, d: 2.2 },
  { l: "28%", t: "6%", s: 24, d: 1.5 },
];
const POLEN = [6, 17, 29, 41, 55, 66, 78, 91];

/** Celdas de panal que flotan y polen que sube (fondo de las escenas y del ingreso). */
export function FondoPanal() {
  return (
    <>
      {CELDAS.map((c, i) => (
        <span key={i} className="escena-hex" style={{ left: c.l, top: c.t, width: c.s, height: Math.round(c.s * 1.1), animationDelay: `-${c.d}s, -${(c.d * 1.7).toFixed(2)}s, -${(c.d * 0.6).toFixed(2)}s` }} />
      ))}
      {POLEN.map((x, i) => (
        <span
          key={x}
          className="escena-polen"
          style={{ left: `${x}%`, width: 5 + (i % 3) * 3, height: 5 + (i % 3) * 3, animationDuration: `${(6 + (i % 4) * 1.3).toFixed(1)}s, ${(1.9 + (i % 3) * 0.5).toFixed(1)}s`, animationDelay: `-${(i * 1.9).toFixed(1)}s, -${(i * 0.7).toFixed(1)}s` }}
        />
      ))}
    </>
  );
}
