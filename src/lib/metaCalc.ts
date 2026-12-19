// ─── Meta de diciembre: cálculos puros (sin plata), compartidos por el admin y el link público ───

const ms = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const diasEntre = (a: string, b: string) => Math.round((ms(b) - ms(a)) / 86400000);

export interface RitmoMeta {
  total: number; // días de la meta
  transcurridos: number; // días ya vividos (incluye hoy)
  restantes: number; // días que quedan después de hoy
  esperado: number; // % que "deberíamos" llevar a esta altura
  estado: "antes" | "en-curso" | "terminada";
}

export function ritmo(desde: string, hasta: string, hoy: string): RitmoMeta {
  const total = Math.max(1, diasEntre(desde, hasta) + 1);
  if (hoy < desde) return { total, transcurridos: 0, restantes: total, esperado: 0, estado: "antes" };
  if (hoy > hasta) return { total, transcurridos: total, restantes: 0, esperado: 100, estado: "terminada" };
  const transcurridos = diasEntre(desde, hoy) + 1;
  return { total, transcurridos, restantes: total - transcurridos, esperado: (transcurridos / total) * 100, estado: "en-curso" };
}

export interface Mensaje {
  tono: "logrado" | "bien" | "alerta" | "inicio" | "fin";
  titulo: string;
  texto: string;
}

const r0 = (n: number) => Math.round(n);

/** Mensaje motivador SOLO con porcentajes y días (nunca plata). */
export function mensajeMeta(pct: number, premio: string, rt: RitmoMeta): Mensaje {
  const falta = Math.max(0, 100 - pct);
  const dias = rt.restantes === 1 ? "1 día" : `${rt.restantes} días`;
  if (pct >= 100) return { tono: "logrado", titulo: "¡META CUMPLIDA! 🎉", texto: `¡Lo lograron! ${premio} asegurado. Cada venta de más es un regalo extra 🎁` };
  if (rt.estado === "antes") return { tono: "inicio", titulo: "¡Prepárense! 🎄", texto: "La meta arranca muy pronto. ¡Vamos con toda!" };
  if (rt.estado === "terminada") return { tono: "fin", titulo: `La meta cerró en ${r0(pct)}%`, texto: `Faltó el ${r0(falta)}%. ¡Gracias por el esfuerzo, el próximo año lo logramos! 💛` };
  if (pct <= 0) return { tono: "alerta", titulo: "¡Arranquemos con todo! 🚀", texto: `Quedan ${dias} para llegar al 100%. ¡Cada venta cuenta!` };
  if (pct >= rt.esperado) {
    const arriba = pct - rt.esperado;
    return {
      tono: "bien",
      titulo: arriba >= 5 ? "¡Vamos adelantadas! 🔥" : "¡Vamos al ritmo justo! 👏",
      texto: `Falta el ${r0(falta)}% y quedan ${dias}. ${arriba >= 5 ? `Vamos ${r0(arriba)} puntos por encima de lo esperado.` : "Si seguimos así, lo logramos."} ¡No aflojen!`,
    };
  }
  // Por debajo del ritmo: cuánto hay que subir las ventas diarias (en %)
  const diarioActual = pct / Math.max(1, rt.transcurridos);
  const diarioNecesario = falta / Math.max(1, rt.restantes);
  const aumento = rt.restantes > 0 ? r0((diarioNecesario / diarioActual - 1) * 100) : 0;
  return {
    tono: "alerta",
    titulo: "¡Necesitamos aumentar las ventas! 💪",
    texto:
      rt.restantes > 0
        ? `Falta el ${r0(falta)}% y quedan ${dias}. Vamos ${r0(rt.esperado - pct)} puntos por debajo del ritmo: hay que vender ${aumento > 0 ? `un ${aumento}% más cada día` : "un poquito más cada día"} para lograrlo.`
        : `¡Hoy es el último día y falta el ${r0(falta)}%! A darlo todo 💥`,
  };
}

/** Para las colaboradoras: solo frases motivadoras (sin porcentajes ni plata). */
export function mensajeSinNumeros(pct: number, premio: string, rt: RitmoMeta): Mensaje {
  const dias = rt.restantes === 1 ? "Queda 1 día" : `Quedan ${rt.restantes} días`;
  const diferencia = rt.esperado - pct; // > 0: vamos por debajo del ritmo
  if (pct >= 100) return { tono: "logrado", titulo: "¡META CUMPLIDA! 🎉", texto: `¡Lo lograron! ${premio} asegurado. Gracias por tanto esfuerzo, equipo 💛` };
  if (rt.estado === "antes") return { tono: "inicio", titulo: "¡Prepárense! 🎄", texto: "La meta arranca muy pronto. ¡Vamos con toda!" };
  if (rt.estado === "terminada") return { tono: "fin", titulo: "La meta terminó 💛", texto: "¡Gracias por el esfuerzo de todo el equipo!" };
  if (pct >= 90) return { tono: "bien", titulo: "¡Ya casi lo logramos! 🎯", texto: `Estamos muy, muy cerca. ${dias}: ¡un último empujón y es nuestro!` };
  if (diferencia <= -5) return { tono: "bien", titulo: "¡Vamos adelantadas! 🔥", texto: `Vamos por encima del ritmo que necesitamos. ${dias}: ¡no aflojen, sigan así!` };
  if (diferencia <= 0) return { tono: "bien", titulo: "¡Vamos al ritmo justo! 👏", texto: `Si seguimos así, lo logramos. ${dias}: ¡cada venta cuenta!` };
  if (rt.restantes === 0) return { tono: "alerta", titulo: "¡Hoy es el último día! 💥", texto: "¡A darlo todo! Cada cliente que atendamos hoy nos acerca a la meta." };
  if (diferencia < 6) return { tono: "alerta", titulo: "¡Estamos cerquita del ritmo! 💪", texto: `Vamos un poquito por debajo. ${dias}: con un empujoncito más cada día lo logramos.` };
  if (diferencia < 15) return { tono: "alerta", titulo: "¡Necesitamos aumentar las ventas! 💪", texto: `Vamos por debajo del ritmo. ${dias}: hay que vender más cada día, ofrecer, recomendar y atender con toda.` };
  return { tono: "alerta", titulo: "¡A meterle con todo! 🚨", texto: `Vamos bastante por debajo del ritmo. ${dias}: necesitamos vender mucho más cada día. ¡Sí se puede, equipo!` };
}
