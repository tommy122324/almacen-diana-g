"use client";
// ─── Sonidos de la app (sintetizados con Web Audio: sin archivos, no pesan nada) ───

export type Sonido = "entrada" | "salida" | "guino" | "logro" | "meta" | "moneda" | "pop" | "ok" | "error" | "aviso" | "whoosh" | "brillo" | "navidad";

const CLAVE = "cb-sonidos";
let ctx: AudioContext | null = null;
let maestro: GainNode | null = null;

export function sonidosActivos(): boolean {
  try {
    return localStorage.getItem(CLAVE) !== "0";
  } catch {
    return true;
  }
}
export function setSonidosActivos(v: boolean) {
  try {
    localStorage.setItem(CLAVE, v ? "1" : "0");
  } catch {}
  window.dispatchEvent(new Event("cb-sonidos"));
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    try {
      ctx = new C();
      maestro = ctx.createGain();
      maestro.gain.value = 0.8;
      maestro.connect(ctx.destination);
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

/** Desbloquea el audio (los navegadores exigen un toque del usuario). */
export function cebarAudio() {
  audio();
}

function nota(c: AudioContext, frec: number, t0: number, dur: number, vol = 0.12, tipo: OscillatorType = "triangle", hasta?: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(frec, t0);
  if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(maestro!);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/** Zumbido de abeja: diente de sierra con vibrato, filtrado para que suene suave. */
function zumbido(c: AudioContext, t0: number, dur: number, vol = 0.035, desde = 180, hasta = 230) {
  const o = c.createOscillator();
  const lfo = c.createOscillator();
  const lfoG = c.createGain();
  const filtro = c.createBiquadFilter();
  const g = c.createGain();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(desde, t0);
  o.frequency.linearRampToValueAtTime(hasta, t0 + dur);
  lfo.frequency.value = 26;
  lfoG.gain.value = 14;
  lfo.connect(lfoG).connect(o.frequency);
  filtro.type = "lowpass";
  filtro.frequency.value = 950;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.12);
  g.gain.setValueAtTime(vol, t0 + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(filtro).connect(g).connect(maestro!);
  o.start(t0);
  lfo.start(t0);
  o.stop(t0 + dur + 0.05);
  lfo.stop(t0 + dur + 0.05);
}

/** Soplido (ruido filtrado que barre de grave a agudo): sensación de vuelo rápido. */
let ruido: AudioBuffer | null = null;
function whoosh(c: AudioContext, t0: number, dur = 0.55, vol = 0.06, desde = 300, hasta = 2600) {
  if (!ruido) {
    ruido = c.createBuffer(1, c.sampleRate * 1, c.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = ruido;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(desde, t0);
  bp.frequency.exponentialRampToValueAtTime(hasta, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(bp).connect(g).connect(maestro!);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

/** Destellos agudos (escala pentatónica) — "brillo mágico". */
function destellos(c: AudioContext, t0: number, n = 7, vol = 0.035) {
  const escala = [2093, 2349, 2637, 3136, 3520, 4186];
  for (let i = 0; i < n; i++) nota(c, escala[(i * 3 + 1) % escala.length], t0 + i * 0.055, 0.22, vol, "sine");
}

export function sonar(s: Sonido) {
  if (!sonidosActivos()) return;
  const c = audio();
  if (!c || !maestro) return;
  const t = c.currentTime + 0.02;
  try {
    switch (s) {
      case "entrada":
        // Vuelo (2,3 s) con un "acercamiento" y llegada con acorde + destellos
        zumbido(c, t, 1.2, 0.03, 160, 260);
        zumbido(c, t + 1.1, 1.25, 0.035, 260, 200);
        whoosh(c, t + 1.7, 0.6, 0.035, 500, 3200);
        [1047, 1319, 1568, 2093].forEach((f, i) => nota(c, f, t + 2.3 + i * 0.07, 0.7, 0.09));
        destellos(c, t + 2.45, 7, 0.03);
        break;
      case "guino":
        nota(c, 1700, t, 0.12, 0.07, "sine", 2600);
        break;
      case "salida":
        [1568, 1319, 1047, 784].forEach((f, i) => nota(c, f, t + i * 0.11, 0.55, 0.09));
        break;
      case "whoosh":
        whoosh(c, t, 0.5, 0.06);
        zumbido(c, t, 0.7, 0.025, 240, 320);
        break;
      case "brillo":
        destellos(c, t, 8, 0.035);
        break;
      case "navidad": {
        // "Jingle bells" + cascabeles
        const E = 659, G = 784, C = 523, D = 587;
        const mel: [number, number][] = [[E, 0.16], [E, 0.16], [E, 0.32], [E, 0.16], [E, 0.16], [E, 0.32], [E, 0.16], [G, 0.16], [C, 0.24], [D, 0.08], [E, 0.5]];
        let x = t;
        for (const [f, d] of mel) {
          nota(c, f, x, d * 0.95, 0.08, "triangle");
          nota(c, f * 2, x, d * 0.6, 0.02, "sine");
          x += d;
        }
        for (let i = 0; i < 10; i++) nota(c, 3520 + (i % 3) * 300, t + i * 0.22, 0.08, 0.018, "square");
        destellos(c, x, 6, 0.03);
        break;
      }
      case "pop":
        nota(c, 620, t, 0.07, 0.07, "sine", 980);
        break;
      case "ok":
        nota(c, 880, t, 0.08, 0.045);
        nota(c, 1320, t + 0.07, 0.18, 0.045);
        break;
      case "aviso":
        nota(c, 740, t, 0.09, 0.05);
        nota(c, 587, t + 0.1, 0.16, 0.05);
        break;
      case "error":
        nota(c, 330, t, 0.16, 0.07, "triangle", 260);
        nota(c, 262, t + 0.15, 0.26, 0.07, "triangle", 196);
        break;
      case "moneda":
        nota(c, 988, t, 0.09, 0.09, "square");
        nota(c, 1319, t + 0.08, 0.45, 0.08, "square");
        break;
      case "logro":
        [523, 659, 784, 1047].forEach((f, i) => nota(c, f, t + i * 0.09, 0.3, 0.1));
        [1047, 1319, 1568].forEach((f) => nota(c, f, t + 0.4, 0.9, 0.07));
        break;
      case "meta":
        [784, 784, 784].forEach((f, i) => nota(c, f, t + i * 0.13, 0.12, 0.1, "square"));
        nota(c, 1047, t + 0.42, 0.5, 0.11, "square");
        [1047, 1319, 1568, 2093].forEach((f) => nota(c, f, t + 0.75, 1.3, 0.06));
        [2637, 3136, 2637, 3520].forEach((f, i) => nota(c, f, t + 0.9 + i * 0.12, 0.25, 0.04, "sine"));
        break;
    }
  } catch {
    /* el audio nunca debe romper la app */
  }
}
