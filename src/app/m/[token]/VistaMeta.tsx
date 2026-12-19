"use client";
// Vista de las colaboradoras: SOLO frases y una barra aproximada.
// No se conecta a la base de datos: pide los datos ya preparados a /api/meta (servidor).
import { useEffect, useRef, useState } from "react";
import type { MetaVista } from "./datos";
import { EscenaNavidad, BarraMeta, ConfetiNavidad, BotonMusica } from "@/components/Navidad";
import { sonar, cebarAudio } from "@/lib/sonidos";

const MI_VERSION = process.env.NEXT_PUBLIC_BUILD_ID || "dev";

const hoyLocal = () => {
  const f = new Date();
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
};

const fechaLarga = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long" }).format(new Date(y, m - 1, d));
};

export function VistaMeta({ token, inicial }: { token: string; inicial: MetaVista }) {
  const [v, setV] = useState(inicial);
  const hastaRef = useRef(inicial.hasta);
  useEffect(() => {
    hastaRef.current = v.hasta;
  }, [v.hasta]);

  // Se actualiza sola cada minuto y al volver a la pestaña
  useEffect(() => {
    const cargar = async () => {
      // Si se publicó una versión nueva de la página, se recarga sola
      if (MI_VERSION !== "dev") {
        try {
          const r = await fetch("/api/version", { cache: "no-store" });
          const { id } = r.ok ? await r.json() : { id: null };
          if (id && id !== MI_VERSION) {
            window.location.reload();
            return;
          }
        } catch {
          /* sin conexión: seguir */
        }
      }
      try {
        const r = await fetch(`/api/meta/${token}`, { cache: "no-store" });
        if (r.ok) {
          const j = (await r.json()) as { ok: boolean; vista?: MetaVista };
          if (j.ok && j.vista) setV(j.vista);
        } else if (r.status === 404 && hoyLocal() > hastaRef.current) {
          window.location.reload(); // la meta terminó: mostrar el aviso
        }
      } catch {
        /* sin conexión: se intenta en el próximo minuto */
      }
    };
    const id = window.setInterval(cargar, 60000);
    const alVolver = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [token]);

  // Primer toque: suena el jingle (los navegadores no dejan sonar sin un toque)
  useEffect(() => {
    const f = () => {
      cebarAudio();
      sonar("navidad");
    };
    window.addEventListener("pointerdown", f, { once: true });
    return () => window.removeEventListener("pointerdown", f);
  }, []);

  const logro = v.metas.some((m) => m.logrado);

  return (
    <EscenaNavidad completo>
      {logro && <ConfetiNavidad />}
      <main className="mx-auto max-w-3xl px-4 pb-44 pt-24 sm:pt-28">
        <div className="text-center">
          {v.negocio && <div className="nav-chip mx-auto inline-block rounded-full px-4 py-1 text-xs font-bold uppercase tracking-[0.2em] text-amber-100">{v.negocio}</div>}
          <h1 className="nav-titulo mt-3 text-4xl font-black leading-tight sm:text-6xl">🎄 {v.titulo}</h1>
          <p className="mt-2 text-sm font-semibold text-white/80 sm:text-base">
            Del {fechaLarga(v.desde)} al {fechaLarga(v.hasta)}
          </p>
          {v.dia.estado === "en-curso" && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
              <span className="nav-chip rounded-full px-4 py-1.5 text-white">
                {v.dia.restantes > 0 ? `⏳ Quedan ${v.dia.restantes} ${v.dia.restantes === 1 ? "día" : "días"}` : "🔥 ¡Hoy es el último día!"}
              </span>
              <span className="nav-chip rounded-full px-4 py-1.5 text-white/80">
                Día {v.dia.transcurridos} de {v.dia.total}
              </span>
            </div>
          )}
        </div>

        <div className="mt-8 space-y-6">
          {v.metas.map((m, i) => (
            <BarraMeta key={m.titulo} sinNumeros emoji={m.emoji} titulo={m.titulo} premio={m.premio} pct={m.nivel} mensaje={m.mensaje} retraso={i * 450} />
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center gap-3 text-center text-xs text-white/60">
          <BotonMusica />
          <span>Se actualiza sola cada minuto · ¡Feliz Navidad! 🎅</span>
        </div>
      </main>
    </EscenaNavidad>
  );
}
