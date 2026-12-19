import { createClient } from "@supabase/supabase-js";

/** Lo que ve una colaboradora: SOLO porcentajes, nunca plata. */
export interface MetaPublica {
  titulo: string;
  premio1: string;
  premio2: string;
  desde: string;
  hasta: string;
  hoy: string;
  negocio: string;
  pct1: number;
  pct2: number;
}

const TOKEN = /^[0-9a-f]{20,64}$/i;

export async function obtenerMetaPublica(token: string): Promise<MetaPublica | null> {
  if (!TOKEN.test(token)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("meta_publica", { p_token: token });
  if (error || !data) return null;
  const r = data as Record<string, unknown>;
  const s = (v: unknown) => String(v ?? "");
  // Meta terminada (ej: 1 de enero): el link ya no funciona
  if (s(r.hoy) && s(r.hasta) && s(r.hoy) > s(r.hasta)) return null;
  return {
    titulo: s(r.titulo) || "Meta de diciembre",
    premio1: s(r.premio1),
    premio2: s(r.premio2),
    desde: s(r.desde),
    hasta: s(r.hasta),
    hoy: s(r.hoy),
    negocio: s(r.negocio),
    pct1: Number(r.pct1 ?? 0),
    pct2: Number(r.pct2 ?? 0),
  };
}
