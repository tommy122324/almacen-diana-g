"use client";
import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { LayoutDashboard, NotebookPen, Package, FileBarChart, Settings, Clock, ListChecks, Receipt, ClipboardList, ReceiptText, Truck, CalendarDays, Star, Gift } from "lucide-react";
import { useStore } from "@/lib/store";

type Grupo = "diario" | "clientes" | "negocio";
const GRUPOS: { id: Grupo; titulo: string }[] = [
  { id: "diario", titulo: "Día a día" },
  { id: "clientes", titulo: "Clientes" },
  { id: "negocio", titulo: "Negocio" },
];

const items = [
  { href: "/", label: "Panel", corto: "Panel", icon: LayoutDashboard, soloAdmin: false, menuPerfil: false, grupo: "diario" as Grupo },
  { href: "/dia", label: "Registro del día", corto: "Registro", icon: NotebookPen, soloAdmin: false, menuPerfil: false, grupo: "diario" as Grupo },
  { href: "/apartados", label: "Apartados", corto: "Apartados", icon: Package, soloAdmin: false, menuPerfil: false, grupo: "diario" as Grupo },
  { href: "/pedidos", label: "Pedidos", corto: "Pedidos", icon: ClipboardList, soloAdmin: false, menuPerfil: false, grupo: "diario" as Grupo },
  { href: "/tareas", label: "Tareas", corto: "Tareas", icon: ListChecks, soloAdmin: false, menuPerfil: false, grupo: "diario" as Grupo },
  { href: "/nomina", label: "Nómina", corto: "Nómina", icon: Clock, soloAdmin: false, menuPerfil: false, grupo: "diario" as Grupo },
  // En celular, estos viven en el menú de perfil (no en la barra inferior)
  { href: "/recibos", label: "Recibos", corto: "Recibos", icon: ReceiptText, soloAdmin: true, menuPerfil: true, grupo: "clientes" as Grupo },
  { href: "/calificaciones", label: "Calificación almacén", corto: "Calificación", icon: Star, soloAdmin: true, menuPerfil: true, grupo: "clientes" as Grupo },
  { href: "/meta", label: "Meta Navidad", corto: "Meta", icon: Gift, soloAdmin: true, menuPerfil: true, grupo: "negocio" as Grupo },
  { href: "/proveedores", label: "Proveedores", corto: "Proveedores", icon: Truck, soloAdmin: true, menuPerfil: true, grupo: "negocio" as Grupo },
  { href: "/temporadas", label: "Temporadas", corto: "Temporadas", icon: CalendarDays, soloAdmin: true, menuPerfil: true, grupo: "negocio" as Grupo },
  { href: "/gastos-mensuales", label: "Gastos Mensuales", corto: "Gastos", icon: Receipt, soloAdmin: true, menuPerfil: true, grupo: "negocio" as Grupo },
  { href: "/reportes", label: "Reportes", corto: "Reportes", icon: FileBarChart, soloAdmin: true, menuPerfil: true, grupo: "negocio" as Grupo },
  { href: "/ajustes", label: "Ajustes", corto: "Ajustes", icon: Settings, soloAdmin: true, menuPerfil: true, grupo: "negocio" as Grupo },
];

/** `barra` = barra inferior del celular: oculta los ítems que van en el menú de perfil. */
export function Nav({ barra = false }: { barra?: boolean }) {
  const path = usePathname();
  const esAdmin = useStore((s) => s.esAdmin);
  const visibles = items.filter((i) => (!i.soloAdmin || esAdmin) && !(barra && i.menuPerfil));

  // Píldora que se desliza hasta la opción activa
  const cont = useRef<HTMLElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const cuantos = visibles.length;
  useLayoutEffect(() => {
    const c = cont.current;
    if (!c) return;
    const medir = () => {
      const a = c.querySelector<HTMLElement>("[data-activo]");
      const n = a && a.offsetWidth ? { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight } : null;
      setPos((p) => (p && n && p.x === n.x && p.y === n.y && p.w === n.w && p.h === n.h ? p : n));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(c);
    return () => ro.disconnect();
  }, [path, esAdmin, cuantos]);
  const pildora = pos && <span aria-hidden className="cb-pildora" style={{ width: pos.w, height: pos.h, transform: `translate(${pos.x}px, ${pos.y}px)` }} />;

  const enlace = ({ href, label, corto, icon: Icon }: (typeof items)[number]) => {
    // El colaborador ve nombres en primera persona
    let etiqueta = label;
    let etiquetaCorta = corto;
    if (!esAdmin && href === "/nomina") { etiqueta = "Mi entrada"; etiquetaCorta = "Entrada"; }
    if (!esAdmin && href === "/tareas") { etiqueta = "Mis tareas"; etiquetaCorta = "Tareas"; }
    const activo = path === href;
    return (
      <Link
        key={href}
        href={href}
        data-activo={activo || undefined}
        className={clsx(
          "group relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-all duration-300 md:flex-none md:flex-row md:gap-2.5 md:px-3 md:py-2 md:text-[13.5px]",
          activo
            ? clsx("text-white", !pos && "bg-gradient-to-r from-amber-500 to-orange-500 shadow-md shadow-orange-500/25")
            : "text-stone-500 hover:bg-amber-50 hover:text-amber-800 md:hover:translate-x-1",
        )}
      >
        <Icon className={clsx("h-5 w-5 shrink-0 transition-transform duration-300 md:h-4 md:w-4", activo ? "cb-pop" : "group-hover:-rotate-6 group-hover:scale-125")} />
        <span className="md:hidden">{etiquetaCorta}</span>
        <span className="hidden truncate md:inline">{etiqueta}</span>
      </Link>
    );
  };

  // Barra del celular (o colaborador con pocas opciones): lista simple
  if (barra || !esAdmin) {
    return (
      <nav ref={cont} className="relative flex gap-1 md:flex-col">
        {pildora}
        {visibles.map(enlace)}
      </nav>
    );
  }

  // Escritorio: agrupado por secciones
  return (
    <nav ref={cont} className="relative flex flex-col gap-3">
      {pildora}
      {GRUPOS.map((g) => {
        const del = visibles.filter((i) => i.grupo === g.id);
        if (!del.length) return null;
        return (
          <div key={g.id} className="flex flex-col gap-0.5">
            <div className="px-3 pb-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-stone-400">{g.titulo}</div>
            {del.map(enlace)}
          </div>
        );
      })}
    </nav>
  );
}
