// ─── SOLO SERVIDOR ───
// Arma lo que ve una colaboradora en el link de la meta. Se ejecuta en el servidor:
// el navegador nunca recibe la dirección de la base de datos, llaves, plata ni porcentajes exactos.
import { createClient } from "@supabase/supabase-js";
import { ritmo, mensajeSinNumeros, type Mensaje, type RitmoMeta } from "@/lib/metaCalc";

export interface MetaVista {
  titulo: string;
  negocio: string;
  desde: string;
  hasta: string;
  dia: Pick<RitmoMeta, "estado" | "restantes" | "transcurridos" | "total">;
  metas: { emoji: string; titulo: string; premio: string; nivel: number; logrado: boolean; mensaje: Mensaje }[];
}

/** Formato exacto del token que genera el sistema (18 bytes aleatorios en hexadecimal). */
export const TOKEN_VALIDO = /^[0-9a-f]{36}$/i;

function cliente() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Preferimos la llave de servicio (solo vive en el servidor); si no está, la pública.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Nivel de la barra en pasos de 5 (aproximado, nunca el porcentaje exacto). */
const nivel = (pct: number) => (pct >= 100 ? 100 : pct <= 0 ? 0 : Math.max(5, Math.floor(pct / 5) * 5));

export async function obtenerVistaMeta(token: string): Promise<MetaVista | null> {
  if (!TOKEN_VALIDO.test(token)) return null;
  const sb = cliente();
  if (!sb) return null;
  const { data, error } = await sb.rpc("meta_publica", { p_token: token });
  if (error || !data) return null;
  const r = data as Record<string, unknown>;
  const s = (v: unknown) => String(v ?? "");
  const hoy = s(r.hoy);
  const desde = s(r.desde);
  const hasta = s(r.hasta);
  // Meta terminada (ej: 1 de enero): el link ya no funciona
  if (!hoy || !hasta || hoy > hasta) return null;

  const rt = ritmo(desde, hasta, hoy);
  const pct1 = Number(r.pct1 ?? 0);
  const pct2 = Number(r.pct2 ?? 0);
  const premio1 = s(r.premio1) || "Meta 1";
  const premio2 = s(r.premio2) || "Meta 2";
  return {
    titulo: s(r.titulo) || "Meta de diciembre",
    negocio: s(r.negocio),
    desde,
    hasta,
    dia: { estado: rt.estado, restantes: rt.restantes, transcurridos: rt.transcurridos, total: rt.total },
    metas: [
      { emoji: "💰", titulo: "Meta 1", premio: premio1, nivel: nivel(pct1), logrado: pct1 >= 100, mensaje: mensajeSinNumeros(pct1, premio1, rt) },
      { emoji: "🏡", titulo: "Meta 2", premio: premio2, nivel: nivel(pct2), logrado: pct2 >= 100, mensaje: mensajeSinNumeros(pct2, premio2, rt) },
    ],
  };
}
