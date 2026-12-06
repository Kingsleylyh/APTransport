// Synthesised sound effects (no BGM, no third-party audio). Run: node scripts/make-sfx.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const RATE = 44100;
const out = new URL("../public/sfx/", import.meta.url);
mkdirSync(out, { recursive: true });

const wav = (samples) => {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + samples.length * 2, 4); buf.write("WAVE", 8);
  buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => buf.writeInt16LE(Math.max(-1, Math.min(1, s)) * 32767, 44 + i * 2));
  return buf;
};
const make = (sec, fn) => Array.from({ length: Math.round(sec * RATE) }, (_, i) => fn(i / RATE));
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
let seed = 1;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

const files = {
  // scanner "beep": two short square-ish tones
  "beep.wav": make(0.32, (t) => {
    const f = t < 0.14 ? 1760 : 2350;
    const g = t < 0.12 || (t > 0.16 && t < 0.3) ? 1 : 0;
    return 0.35 * g * Math.tanh(3 * Math.sin(2 * Math.PI * f * t)) * Math.min(1, (0.32 - t) * 40);
  }),
  // UI tap
  "tap.wav": make(0.08, (t) => 0.5 * Math.sin(2 * Math.PI * 900 * t) * env(t, 0.002, 0.015)),
  // booking success chime: rising two notes
  "chime.wav": make(0.7, (t) => {
    const n = (f, t0) => (t >= t0 ? Math.sin(2 * Math.PI * f * (t - t0)) * env(t - t0, 0.005, 0.25) : 0);
    return 0.28 * (n(1046.5, 0) + n(1568, 0.12) + 0.4 * n(2093, 0.12));
  }),
  // whoosh for transitions: filtered noise swell
  "whoosh.wav": (() => {
    let y = 0;
    return make(0.5, (t) => {
      const cut = 0.05 + 0.25 * Math.sin((Math.PI * t) / 0.5);
      y += cut * (noise() - y);
      return 0.9 * y * Math.sin((Math.PI * t) / 0.5);
    });
  })(),
  // fast clock ticking (for the clock fast-forward)
  "ticks.wav": make(0.9, (t) => {
    const p = (t * 14) % 1;
    return 0.4 * noise() * Math.exp(-p * 60) * (1 - t / 1.2);
  }),
  // short "strike" swish for the red line in the intro
  "swish.wav": (() => {
    let y = 0;
    return make(0.25, (t) => {
      y += 0.3 * (noise() - y);
      return 0.5 * y * env(t, 0.02, 0.06);
    });
  })(),
  // "glass on table" clink
  "clink.wav": make(0.4, (t) => 0.25 * (Math.sin(2 * Math.PI * 2600 * t) + 0.5 * Math.sin(2 * Math.PI * 3900 * t)) * env(t, 0.001, 0.08)),
};
for (const [name, s] of Object.entries(files)) writeFileSync(new URL(name, out), wav(s));
console.log("wrote", Object.keys(files).join(", "));
