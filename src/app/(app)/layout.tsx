"use client";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { useStore } from "@/lib/store";
import { suscribirCambios } from "@/lib/realtime";
import { useHydrated } from "@/lib/useHydrated";
import { useStoreHydrated } from "@/lib/useStoreHydrated";
import { usuarioActual, logout } from "@/lib/auth";
import { confirmar } from "@/lib/alerta";
import { Nav } from "@/components/Nav";
import { PerfilMenu } from "@/components/PerfilMenu";
import { BusinessSelector } from "@/components/BusinessSelector";
import { NotificacionesPedidos } from "@/components/NotificacionesPedidos";
import { CodigoGate } from "@/components/CodigoGate";
import { EstadoConexion } from "@/components/EstadoConexion";
import { SincronizadorOffline } from "@/components/SincronizadorOffline";
import { ActualizacionDisponible } from "@/components/ActualizacionDisponible";
import { SaludoBienvenida } from "@/components/SaludoBienvenida";
import { IntroAbeja, DespedidaAbeja, Celebraciones, VigilanteLogros, BotonSonido, DURACION_DESPEDIDA } from "@/components/EscenasAbeja";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  const storeHydrated = useStoreHydrated();
  const router = useRouter();
  const pathname = usePathname();
  const [autorizado, setAutorizado] = useState(false);
  const [desbloqueado, setDesbloqueado] = useState(false);
  const [despidiendo, setDespidiendo] = useState(false);
  const cargando = useStore((s) => s.cargando);
  const cargado = useStore((s) => s.cargado);
  const esAdmin = useStore((s) => s.esAdmin);
  const cargarDesdeSupabase = useStore((s) => s.cargarDesdeSupabase);
  const limpiar = useStore((s) => s.limpiar);
  const negocioActivoId = useStore((s) => s.negocioActivoId);
  const negocios = useStore((s) => s.negocios);
  const nombreNegocio = negocios.find((n) => n.id === negocioActivoId)?.nombre ?? "Almacén";

  useEffect(() => {
    setDesbloqueado(sessionStorage.getItem("cb-desbloqueo") === "1");
  }, []);

  // Tiempo real: cuando cambia algo en la nube (otro dispositivo), refresca.
  useEffect(() => {
    if (!autorizado || !negocioActivoId) return;
    let t: number | undefined;
    const onCambio = () => {
      if (t) window.clearTimeout(t);
      t = window.setTimeout(() => useStore.getState().refrescarRemoto(), 400);
    };
    const cancelar = suscribirCambios(negocioActivoId, onCambio);
    return () => {
      if (t) window.clearTimeout(t);
      cancelar();
    };
  }, [autorizado, negocioActivoId]);

  // Protección: sin sesión de Supabase, al login. Con sesión, carga los datos.
  // Esperamos a que el store rehidrate desde el dispositivo (para no pisar datos offline).
  useEffect(() => {
    if (!hydrated || !storeHydrated) return;
    usuarioActual().then((u) => {
      if (u) {
        setAutorizado(true);
        cargarDesdeSupabase();
      } else {
        router.replace("/login");
      }
    });
  }, [hydrated, storeHydrated, router, cargarDesdeSupabase]);

  async function salir() {
    if (await confirmar("¿Cerrar sesión?", "Tendrás que volver a ingresar con tu correo y contraseña.", "Sí, cerrar sesión")) {
      sessionStorage.removeItem("cb-desbloqueo");
      sessionStorage.removeItem("cb-saludado");
      sessionStorage.removeItem("cb-intro");
      // La abejita se despide antes de cerrar la sesión
      setDespidiendo(true);
      await new Promise((r) => setTimeout(r, DURACION_DESPEDIDA));
      await logout();
      limpiar();
      router.replace("/login");
    }
  }

  if (!hydrated || !storeHydrated || !autorizado || (cargando && !cargado)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-stone-50">
        <div className="animate-bounce text-4xl">🐝</div>
        <div className="text-sm text-stone-400">Cargando tu negocio…</div>
      </div>
    );
  }

  // El colaborador debe ingresar el código del día para desbloquear.
  if (cargado && !esAdmin && !desbloqueado) {
    return (
      <CodigoGate
        onOk={() => {
          sessionStorage.setItem("cb-desbloqueo", "1");
          setDesbloqueado(true);
        }}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[#fdf8f1] bg-[radial-gradient(ellipse_at_top_right,_#fff1db_0%,_transparent_55%)] text-stone-800">
      <NotificacionesPedidos />
      <SincronizadorOffline />
      <ActualizacionDisponible />
      <SaludoBienvenida />
      <IntroAbeja />
      <Celebraciones />
      <VigilanteLogros />
      {despidiendo && <DespedidaAbeja />}
      {/* Barra lateral (escritorio) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-4 border-r border-amber-100 bg-white/80 p-4 backdrop-blur md:flex">
        <div className="flex items-center gap-2 px-1 pt-1">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-400 text-xl shadow-md shadow-orange-500/20"><span id="logo-abeja-pc" className="cb-flotar inline-block">🐝</span></span>
          <span className="truncate text-lg font-extrabold tracking-tight text-stone-800">{nombreNegocio}</span>
        </div>
        <BusinessSelector />
        <div className="cb-scroll -mx-2 min-h-0 flex-1 overflow-y-auto px-2">
          <Nav />
        </div>
        <div className="space-y-1 border-t border-amber-100 pt-3">
          <button
            onClick={salir}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-stone-500 transition hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" /> Cerrar sesión
          </button>
          <BotonSonido className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-stone-500 transition hover:bg-amber-50 hover:text-amber-800" />
          <EstadoConexion />
        </div>
      </aside>

      {/* Contenido */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Encabezado (celular) */}
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-amber-100 bg-white/90 p-3 backdrop-blur md:hidden">
          <span id="logo-abeja-cel" className="text-2xl">🐝</span>
          <div className="flex-1">
            <BusinessSelector />
          </div>
          <EstadoConexion compacto />
          <PerfilMenu onSalir={salir} />
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 md:p-8 md:pb-8"><div key={pathname} className="cb-pagina">
            {children}
          </div>
        </main>

        {/* Barra inferior (celular) */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-amber-100 bg-white/90 p-2 shadow-[0_-4px_20px_-8px_rgba(154,52,18,0.15)] backdrop-blur md:hidden">
          <Nav barra />
        </nav>
      </div>
    </div>
  );
}
