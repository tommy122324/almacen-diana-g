// ─── Meta de diciembre (Fase 7q) — configuración del administrador ───
// Módulo aparte: solo lee/escribe la tabla nueva metas_especiales.
import { createClient } from "@/lib/supabase/client";

export interface MetaEspecial {
  id: string;
  negocioId: string;
  titulo: string;
  desde: string;
  hasta: string;
  meta1: number;
  premio1: string;
  meta2: number;
  premio2: string;
  token: string | null;
}

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const db = () => createClient();

const mMeta = (r: Row): MetaEspecial => ({
  id: s(r.id),
  negocioId: s(r.negocio_id),
  titulo: s(r.titulo),
  desde: s(r.desde),
  hasta: s(r.hasta),
  meta1: Number(r.meta1 ?? 0),
  premio1: s(r.premio1),
  meta2: Number(r.meta2 ?? 0),
  premio2: s(r.premio2),
  token: r.token ? s(r.token) : null,
});

/** La meta más reciente del almacén (o null si aún no se ha creado). */
export async function obtenerMetaEspecial(negocioId: string): Promise<MetaEspecial | null> {
  const { data, error } = await db()
    .from("metas_especiales")
    .select("*")
    .eq("negocio_id", negocioId)
    .order("desde", { ascending: false })
    .order("creado_en", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? mMeta(data) : null;
}

type Datos = Omit<MetaEspecial, "id" | "token">;
const fila = (m: Datos) => ({
  negocio_id: m.negocioId,
  titulo: m.titulo,
  desde: m.desde,
  hasta: m.hasta,
  meta1: m.meta1,
  premio1: m.premio1,
  meta2: m.meta2,
  premio2: m.premio2,
});

export async function guardarMetaEspecial(m: Datos, id?: string): Promise<MetaEspecial> {
  const q = id ? db().from("metas_especiales").update(fila(m)).eq("id", id) : db().from("metas_especiales").insert(fila(m));
  const { data, error } = await q.select().single();
  if (error) throw error;
  return mMeta(data);
}

/** Crea (o cambia) el link público: el link anterior deja de funcionar. */
export async function generarLinkMeta(id: string): Promise<string> {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const { error } = await db().from("metas_especiales").update({ token }).eq("id", id);
  if (error) throw error;
  return token;
}
