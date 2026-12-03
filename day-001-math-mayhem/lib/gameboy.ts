/**
 * A small model of the original Game Boy's sound chip. It renders each game
 * event to samples using the same limits the hardware had: two pulse channels,
 * one 4-bit wave channel, one noise channel, and 16 volume steps.
 */
import type { SoundEvent } from "@/lib/game-sounds";

type Duty = 0.125 | 0.25 | 0.5 | 0.75;

interface Base {
  /** Start and length in seconds. */
  at: number;
  len: number;
  /** 0-15, like the hardware. */
  vol: number;
  /** Volume drops one step every env/64 s. 0 holds it steady. */
  env?: number;
}
interface Pulse extends Base {
  ch: "pulse";
  hz: number;
  duty: Duty;
  /** Hardware pitch slide: every period/128 s, the register moves by itself >> shift. */
  sweep?: { period: number; shift: number; dir: 1 | -1 };
}
interface Wave extends Base {
  ch: "wave";
  hz: number;
}
interface Noise extends Base {
  ch: "noise";
  /** Shift-register clock in Hz. Higher is hissier. */
  clock: number;
  /** 7-bit mode: shorter loop, more metallic. */
  metallic?: boolean;
}
export type Voice = Pulse | Wave | Noise;

/** Rounded-triangle wave table, 32 samples of 4 bits. */
const WAVE_TABLE = [8, 9, 10, 11, 12, 13, 14, 15, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 5, 6, 7];

/** Pitch lives in an 11-bit register, so notes are very slightly off. */
const toRegister = (hz: number) => Math.min(2047, Math.max(0, Math.round(2048 - 131072 / hz)));
const fromRegister = (x: number) => 131072 / (2048 - x);

/** Adds one voice to the mix. Oversampling softens digital harshness. */
export function addVoice(out: Float32Array, rate: number, v: Voice, oversample = 4) {
  const fast = rate * oversample;
  const first = Math.round(v.at * rate);
  const count = Math.round(v.len * rate);
  let phase = 0;
  let lfsr = 0x7fff;
  let reg = v.ch === "noise" ? 0 : toRegister(v.hz);

  for (let i = 0; i < count && first + i < out.length; i++) {
    const t = i / rate;
    const level = v.env ? Math.max(0, v.vol - Math.floor((t * 64) / v.env)) : v.vol;
    if (level === 0) break;

    if (v.ch === "pulse" && v.sweep) {
      const every = v.sweep.period / 128;
      const steps = Math.floor(t / every) - Math.floor((i - 1) / rate / every);
      if (i > 0 && steps > 0) {
        reg += v.sweep.dir * (reg >> v.sweep.shift);
        if (reg > 2047 || reg < 0) break; // overflow silences the channel, as on hardware
      }
    }

    let sum = 0;
    for (let k = 0; k < oversample; k++) {
      if (v.ch === "noise") {
        phase += v.clock / fast;
        while (phase >= 1) {
          phase -= 1;
          const bit = (lfsr ^ (lfsr >> 1)) & 1;
          lfsr = (lfsr >> 1) | (bit << 14);
          if (v.metallic) lfsr = (lfsr & ~0x40) | (bit << 6);
        }
        sum += lfsr & 1 ? -1 : 1;
      } else {
        phase = (phase + fromRegister(reg) / fast) % 1;
        sum += v.ch === "pulse" ? (phase < v.duty ? 1 : -1) : WAVE_TABLE[Math.floor(phase * 32)] / 7.5 - 1;
      }
    }
    out[first + i] += (sum / oversample) * (level / 15) * 0.25;
  }
}

/* ------------------------------- the tunes ------------------------------- */

const N = {
  C4: 261.6, G4: 392, A4: 440, B4: 493.9,
  C5: 523.3, D5: 587.3, Eb5: 622.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880,
  C6: 1046.5, D6: 1174.7, E6: 1318.5, F6: 1396.9, G6: 1568, A6: 1760, C7: 2093,
};

/** Notes back to back; the last one rings. */
function run(notes: number[], step: number, o: { duty: Duty; vol: number; at?: number; ring?: number; env?: number }): Pulse[] {
  return notes.map((hz, i) => {
    const last = i === notes.length - 1;
    return {
      ch: "pulse", hz, duty: o.duty, vol: o.vol,
      at: (o.at ?? 0) + i * step,
      len: last ? (o.ring ?? step) : step,
      env: last ? (o.env ?? 2) : 0,
    };
  });
}

export const TUNES: Record<SoundEvent, Voice[]> = {
  count: [{ ch: "pulse", hz: N.C5, duty: 0.5, at: 0, len: 0.14, vol: 13, env: 1 }],
  go: [
    ...run([N.C6, N.C6, N.G6], 0.055, { duty: 0.25, vol: 13, ring: 0.36, env: 2 }),
    { ch: "wave", hz: N.C5, at: 0.11, len: 0.2, vol: 12 },
  ],
  key: [{ ch: "pulse", hz: N.A6, duty: 0.125, at: 0, len: 0.035, vol: 9, env: 1 }],
  correct: [
    ...run([N.A5, N.E6], 0.06, { duty: 0.5, vol: 12, ring: 0.36, env: 2 }),
    ...run([N.E5, N.A5], 0.06, { duty: 0.125, vol: 7, ring: 0.2, env: 2 }),
  ],
  levelup: [
    ...run([N.C5, N.E5, N.G5, N.C6, N.E6, N.G6], 0.06, { duty: 0.25, vol: 13, ring: 0.4, env: 2 }),
    ...run([N.C5, N.E5, N.G5, N.C6, N.E6], 0.06, { duty: 0.125, vol: 6, at: 0.09, ring: 0.3 }), // echo
    { ch: "wave", hz: N.C4, at: 0, len: 0.3, vol: 12 },
    { ch: "wave", hz: N.C5, at: 0.3, len: 0.25, vol: 12 },
  ],
  oneup: [
    ...run([N.G5, N.C6, N.D6, N.F6, N.G6, N.C7], 0.075, { duty: 0.5, vol: 12, ring: 0.45, env: 2 }),
    ...run([N.E5, N.G5, N.A5, N.D6, N.E6, N.G6], 0.075, { duty: 0.25, vol: 8, ring: 0.4, env: 2 }),
    { ch: "wave", hz: N.C5, at: 0.375, len: 0.3, vol: 12 },
  ],
  wrong: [
    { ch: "pulse", hz: 220, duty: 0.5, at: 0, len: 0.09, vol: 13 },
    { ch: "pulse", hz: 156, duty: 0.5, at: 0.1, len: 0.2, vol: 13, env: 1 },
    { ch: "noise", clock: 6000, metallic: true, at: 0, len: 0.08, vol: 8, env: 1 },
  ],
  timeout: [
    { ch: "pulse", hz: N.C6, duty: 0.25, at: 0, len: 0.4, vol: 13, env: 2, sweep: { period: 2, shift: 4, dir: -1 } },
    { ch: "noise", clock: 9000, at: 0.1, len: 0.12, vol: 13 },
    { ch: "noise", clock: 3500, at: 0.22, len: 0.42, vol: 13, env: 2 },
  ],
  over: [
    ...run([N.G5, N.F5, N.Eb5, N.D5, N.C5, N.B4, N.C5], 0.17, { duty: 0.5, vol: 12, ring: 0.8, env: 3 }),
    ...run([N.Eb5, N.D5, N.C5, N.B4, N.A4, N.G4, N.G4], 0.17, { duty: 0.125, vol: 7, ring: 0.6, env: 3 }),
    { ch: "wave", hz: N.C4, at: 0, len: 0.48, vol: 11 },
    { ch: "wave", hz: N.G4 / 2, at: 0.51, len: 0.48, vol: 11 },
    { ch: "wave", hz: N.C4 / 2, at: 1.02, len: 0.7, vol: 11 },
  ],
  pause: run([N.G6, N.D6, N.G6], 0.07, { duty: 0.5, vol: 11, ring: 0.18, env: 1 }),
  resume: run([N.D6, N.G6], 0.07, { duty: 0.5, vol: 11, ring: 0.18, env: 1 }),
  menu: run([N.A5, N.E5, N.C5], 0.06, { duty: 0.25, vol: 11, ring: 0.2, env: 1 }),
};

/* -------------------------------- output -------------------------------- */

export function renderTune(event: SoundEvent, rate: number): Float32Array {
  const voices = TUNES[event];
  const seconds = Math.max(...voices.map((v) => v.at + v.len)) + 0.02;
  const out = new Float32Array(Math.ceil(seconds * rate));
  for (const v of voices) addVoice(out, rate, v);
  dcFilter(out, rate);
  return out;
}

/** The console's output capacitor: removes DC and thins the bass. */
export function dcFilter(out: Float32Array, rate: number) {
  const charge = 0.999958 ** (4194304 / rate);
  let cap = 0;
  for (let i = 0; i < out.length; i++) {
    const x = out[i];
    out[i] = x - cap;
    cap = x - out[i] * charge;
  }
}
