"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User, LogOut, FileBarChart, Settings, Receipt, ReceiptText, Truck, CalendarDays, Star, Gift } from "lucide-react";
import { useStore } from "@/lib/store";
import { BotonSonido } from "@/components/EscenasAbeja";

/** Botón de perfil (celular): abre Reportes, Ajustes y Cerrar sesión. */
export function PerfilMenu({ onSalir }: { onSalir: () => void }) {
  const esAdmin = useStore((s) => s.esAdmin);
  const path = usePathname();
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function fuera(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, []);

  const item = "flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-stone-100";

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setAbierto((v) => !v)}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-700 transition hover:bg-amber-200 active:scale-90"
        aria-label="Perfil"
      >
        <User className="h-5 w-5" />
      </button>
      {abierto && (
        <div className="cb-menu absolute right-0 top-11 z-40 w-48 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
          {esAdmin && (
            <>
              <Link href="/recibos" onClick={() => setAbierto(false)} className={`${item} ${path === "/recibos" ? "text-amber-700" : "text-stone-600"}`}>
                <ReceiptText className="h-4 w-4" /> Recibos
              </Link>
              <Link href="/calificaciones" onClick={() => setAbierto(false)} className={`${item} ${path === "/calificaciones" ? "text-amber-700" : "text-stone-600"}`}>
                <Star className="h-4 w-4" /> Calificación almacén
              </Link>
              <Link href="/meta" onClick={() => setAbierto(false)} className={`${item} ${path === "/meta" ? "text-amber-700" : "text-stone-600"}`}>
                <Gift className="h-4 w-4" /> Meta Navidad 🎄
              </Link>
              <Link href="/proveedores" onClick={() => setAbierto(false)} className={`${item} ${path === "/proveedores" ? "text-amber-700" : "text-stone-600"}`}>
                <Truck className="h-4 w-4" /> Proveedores
              </Link>
              <Link href="/temporadas" onClick={() => setAbierto(false)} className={`${item} ${path === "/temporadas" ? "text-amber-700" : "text-stone-600"}`}>
                <CalendarDays className="h-4 w-4" /> Temporadas
              </Link>
              <Link href="/gastos-mensuales" onClick={() => setAbierto(false)} className={`${item} ${path === "/gastos-mensuales" ? "text-amber-700" : "text-stone-600"}`}>
                <Receipt className="h-4 w-4" /> Gastos Mensuales
              </Link>
              <Link href="/reportes" onClick={() => setAbierto(false)} className={`${item} ${path === "/reportes" ? "text-amber-700" : "text-stone-600"}`}>
                <FileBarChart className="h-4 w-4" /> Reportes
              </Link>
              <Link href="/ajustes" onClick={() => setAbierto(false)} className={`${item} ${path === "/ajustes" ? "text-amber-700" : "text-stone-600"}`}>
                <Settings className="h-4 w-4" /> Ajustes
              </Link>
              <div className="my-1 border-t border-stone-100" />
            </>
          )}
          <BotonSonido className={`${item} w-full text-stone-600`} />
          <button onClick={() => { setAbierto(false); onSalir(); }} className={`${item} w-full text-rose-600 hover:bg-rose-50`}>
            <LogOut className="h-4 w-4" /> Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}
