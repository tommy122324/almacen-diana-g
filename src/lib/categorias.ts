// ─── Categorías automáticas para organizar el Registro del día (solo visual, no cambia datos) ───

export interface Categoria {
  id: string;
  nombre: string;
  emoji: string;
  color: string; // clases de Tailwind para la barra/insignia
}

const norm = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const GASTOS: (Categoria & { claves: string[] })[] = [
  { id: "mercancia", nombre: "Mercancía", emoji: "👗", color: "from-violet-400 to-fuchsia-500", claves: ["mercancia", "ropa", "prenda", "surtido", "surtir", "proveedor", "bodega", "compra", "jean", "blusa", "camisa", "zapato", "tenis", "pantalon", "vestido"] },
  { id: "transporte", nombre: "Transporte y envíos", emoji: "🛵", color: "from-sky-400 to-blue-500", claves: ["taxi", "bus", "uber", "didi", "pasaje", "transporte", "gasolina", "domicilio", "envio", "mensajer", "moto", "parqueadero", "flete"] },
  { id: "comida", nombre: "Comida y bebidas", emoji: "☕", color: "from-amber-400 to-orange-500", claves: ["almuerzo", "desayuno", "comida", "cafe", "tinto", "aromatica", "gaseosa", "empanada", "refrigerio", "onces", "jugo", "pan", "galleta", "botellon", "agua para tomar"] },
  { id: "servicios", nombre: "Servicios y arriendo", emoji: "💡", color: "from-yellow-400 to-amber-500", claves: ["luz", "energia", "servicio", "internet", "gas", "telefono", "celular", "recarga", "arriendo", "alquiler", "administracion", "acueducto", "plan"] },
  { id: "personal", nombre: "Pagos a personal", emoji: "👩‍💼", color: "from-emerald-400 to-teal-500", claves: ["sueldo", "nomina", "quincena", "adelanto", "pago a", "pago de", "salario", "liquidacion", "comision"] },
  { id: "tienda", nombre: "Aseo y tienda", emoji: "🧴", color: "from-cyan-400 to-sky-500", claves: ["aseo", "bolsa", "papel", "jabon", "escoba", "trapero", "limpieza", "gancho", "etiqueta", "cinta", "marcador", "esfero", "fotocopia", "pegante", "decoracion"] },
];
const OTROS_GASTOS: Categoria = { id: "otros", nombre: "Otros gastos", emoji: "📌", color: "from-stone-300 to-stone-400" };

const ENTRADAS: (Categoria & { claves: string[] })[] = [
  { id: "abonos", nombre: "Abonos y apartados", emoji: "📦", color: "from-amber-400 to-orange-500", claves: ["abono", "apartado", "pedido", "saldo"] },
  { id: "prestamos", nombre: "Préstamos", emoji: "🤝", color: "from-violet-400 to-purple-500", claves: ["prestamo", "presto", "prestaron", "credito"] },
  { id: "caja", nombre: "Base y caja", emoji: "🧰", color: "from-sky-400 to-blue-500", claves: ["base", "caja", "cambio", "sencillo", "monedas"] },
  { id: "devoluciones", nombre: "Devoluciones", emoji: "↩️", color: "from-emerald-400 to-teal-500", claves: ["devolucion", "devolvieron", "reembolso"] },
];
const OTRAS_ENTRADAS: Categoria = { id: "otras", nombre: "Otras entradas", emoji: "💵", color: "from-stone-300 to-stone-400" };

function clasificar(concepto: string, lista: (Categoria & { claves: string[] })[], otros: Categoria): Categoria {
  const t = norm(concepto);
  return lista.find((c) => c.claves.some((k) => t.includes(k))) ?? otros;
}

// Los gastos que crea la nómina ("Nómina Sofía del ...") SIEMPRE van a Pagos a personal,
// diga lo que diga la nota (ej: "ropa" no los manda a Mercancía).
export const categoriaGasto = (concepto: string) => {
  if (norm(concepto).trimStart().startsWith("nomina ")) return GASTOS.find((c) => c.id === "personal") ?? OTROS_GASTOS;
  return clasificar(concepto, GASTOS, OTROS_GASTOS);
};
export const categoriaEntrada = (concepto: string) => clasificar(concepto, ENTRADAS, OTRAS_ENTRADAS);

/** Colores por método de pago (para las ventas agrupadas). */
export const COLOR_METODO: Record<string, string> = {
  efectivo: "from-emerald-400 to-green-500",
  nequi: "from-fuchsia-400 to-purple-500",
  daviplata: "from-rose-400 to-red-500",
  tarjeta: "from-sky-400 to-blue-500",
  sistecredito: "from-amber-400 to-orange-500",
  addi: "from-cyan-400 to-teal-500",
};
export const EMOJI_METODO: Record<string, string> = {
  efectivo: "💵",
  nequi: "📱",
  daviplata: "🔴",
  tarjeta: "💳",
  sistecredito: "🧾",
  addi: "🛍️",
};

/** Agrupa una lista por categoría y ordena los grupos de mayor a menor total. */
export function agrupar<T>(lista: T[], clave: (x: T) => Categoria, monto: (x: T) => number) {
  const m = new Map<string, { cat: Categoria; items: T[]; total: number }>();
  for (const x of lista) {
    const cat = clave(x);
    const g = m.get(cat.id) ?? { cat, items: [], total: 0 };
    g.items.push(x);
    g.total += monto(x);
    m.set(cat.id, g);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}
