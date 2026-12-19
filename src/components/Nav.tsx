"use client";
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
        className={clsx(
          "group relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-all duration-300 md:flex-none md:flex-row md:gap-2.5 md:px-3 md:py-2 md:text-[13.5px]",
          activo
            ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-orange-500/25"
            : "text-stone-500 hover:bg-amber-50 hover:text-amber-800 md:hover:translate-x-1",
        )}
      >
        <Icon className={clsx("h-5 w-5 shrink-0 transition-transform duration-300 md:h-4 md:w-4", activo ? "cb-pop" : "group-hover:scale-110")} />
        <span className="md:hidden">{etiquetaCorta}</span>
        <span className="hidden truncate md:inline">{etiqueta}</span>
      </Link>
    );
  };

  // Barra del celular (o colaborador con pocas opciones): lista simple
  if (barra || !esAdmin) {
    return <nav className="flex gap-1 md:flex-col">{visibles.map(enlace)}</nav>;
  }

  // Escritorio: agrupado por secciones
  return (
    <nav className="flex flex-col gap-3">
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
