// Datos del link de la meta para las colaboradoras (solo frases y una barra aproximada).
// La consulta a la base de datos se hace aquí, en el servidor.
import { NextResponse, type NextRequest } from "next/server";
import { obtenerVistaMeta } from "@/app/m/[token]/datos";

export const dynamic = "force-dynamic";

const CABECERAS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
};

// Límite de consultas por IP (contra abuso o intentos de adivinar links). En memoria del servidor.
const consultas = new Map<string, number[]>();
function permitido(ip: string, max = 20, ventanaMs = 60_000): boolean {
  const ahora = Date.now();
  if (consultas.size > 5000) consultas.clear();
  const previas = (consultas.get(ip) ?? []).filter((t) => ahora - t < ventanaMs);
  previas.push(ahora);
  consultas.set(ip, previas);
  return previas.length <= max;
}

export async function GET(req: NextRequest, ctx: RouteContext<"/api/meta/[token]">) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "desconocida";
  if (!permitido(ip)) return NextResponse.json({ ok: false }, { status: 429, headers: CABECERAS });
  const { token } = await ctx.params;
  const vista = await obtenerVistaMeta(token);
  // Respuesta idéntica para link inválido, cambiado o terminado (no da pistas)
  if (!vista) return NextResponse.json({ ok: false }, { status: 404, headers: CABECERAS });
  return NextResponse.json({ ok: true, vista }, { headers: CABECERAS });
}
