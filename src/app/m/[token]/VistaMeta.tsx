"use client";
import { useEffect, useRef, useState } from "react";
import { obtenerMetaPublica, type MetaPublica } from "./datos";
import { ritmo, mensajeSinNumeros } from "@/lib/metaCalc";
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

export function VistaMeta({ token, inicial }: { token: string; inicial: MetaPublica }) {
  const [d, setD] = useState(inicial);
  const hastaRef = useRef(inicial.hasta);
  useEffect(() => {
    hastaRef.current = d.hasta;
  }, [d.hasta]);

  // Se actualiza sola cada minuto y al volver a la pestaña
  useEffect(() => {
    const cargar = async () => {
      // Si se publicó una versión nueva de la página, se recarga sola (la pantalla puede quedar abierta todo el día)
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
      const n = await obtenerMetaPublica(token);
      if (n) setD(n);
      else if (hoyLocal() > hastaRef.current) window.location.reload(); // la meta terminó: mostrar el aviso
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

  const rt = ritmo(d.desde, d.hasta, d.hoy);
  const m1 = mensajeSinNumeros(d.pct1, d.premio1 || "La meta", rt);
  const m2 = mensajeSinNumeros(d.pct2, d.premio2 || "La meta", rt);
  const logro = d.pct1 >= 100 || d.pct2 >= 100;

  return (
    <EscenaNavidad completo>
      {logro && <ConfetiNavidad />}
      <main className="mx-auto max-w-3xl px-4 pb-44 pt-24 sm:pt-28">
        <div className="text-center">
          {d.negocio && <div className="nav-chip mx-auto inline-block rounded-full px-4 py-1 text-xs font-bold uppercase tracking-[0.2em] text-amber-100">{d.negocio}</div>}
          <h1 className="nav-titulo mt-3 text-4xl font-black leading-tight sm:text-6xl">🎄 {d.titulo}</h1>
          <p className="mt-2 text-sm font-semibold text-white/80 sm:text-base">
            Del {fechaLarga(d.desde)} al {fechaLarga(d.hasta)}
          </p>
          {rt.estado === "en-curso" && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
              <span className="nav-chip rounded-full px-4 py-1.5 text-white">
                {rt.restantes > 0 ? `⏳ Quedan ${rt.restantes} ${rt.restantes === 1 ? "día" : "días"}` : "🔥 ¡Hoy es el último día!"}
              </span>
              <span className="nav-chip rounded-full px-4 py-1.5 text-white/80">
                Día {rt.transcurridos} de {rt.total}
              </span>
            </div>
          )}
        </div>

        <div className="mt-8 space-y-6">
          <BarraMeta sinNumeros emoji="💰" titulo="Meta 1" premio={d.premio1} pct={d.pct1} mensaje={m1} />
          <BarraMeta sinNumeros emoji="🏡" titulo="Meta 2" premio={d.premio2} pct={d.pct2} mensaje={m2} retraso={450} />
        </div>

        <div className="mt-8 flex flex-col items-center gap-3 text-center text-xs text-white/60">
          <BotonMusica />
          <span>Se actualiza sola cada minuto con las ventas del almacén · ¡Feliz Navidad! 🎅</span>
        </div>
      </main>
    </EscenaNavidad>
  );
}
