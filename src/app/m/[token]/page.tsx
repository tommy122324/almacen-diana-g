import type { Metadata } from "next";
import { obtenerMetaPublica } from "./datos";
import { VistaMeta } from "./VistaMeta";
import { EscenaNavidad } from "@/components/Navidad";

type Props = { params: Promise<{ token: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const d = await obtenerMetaPublica(token);
  const titulo = d ? `🎄 ${d.titulo}${d.negocio ? ` · ${d.negocio}` : ""}` : "Meta de diciembre";
  return {
    title: titulo,
    description: "¿Cómo vamos con la meta? Entra y mira el avance del equipo 🎅",
    robots: { index: false, follow: false },
    openGraph: { title: titulo, description: "¿Cómo vamos con la meta? Entra y mira el avance del equipo 🎅", type: "website" },
  };
}

export default async function MetaPublicaPage({ params }: Props) {
  const { token } = await params;
  const d = await obtenerMetaPublica(token);
  if (!d) {
    return (
      <EscenaNavidad completo>
        <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center text-white">
          <div className="text-6xl">🎅</div>
          <h1 className="mt-4 text-2xl font-black">Este link ya no está activo</h1>
          <p className="mt-2 text-sm text-white/70">Pídele a la administradora el link nuevo de la meta.</p>
        </main>
      </EscenaNavidad>
    );
  }
  return <VistaMeta token={token} inicial={d} />;
}
