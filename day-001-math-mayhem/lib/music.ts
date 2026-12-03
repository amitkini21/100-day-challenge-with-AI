/** Two original background loops, written for the Game Boy's four channels. */
import { addVoice, dcFilter, type Voice } from "@/lib/gameboy";

export type Track = "menu" | "game";

export const MUSIC_RATE = 44100;

interface Song {
  bpm: number;
  duty: 0.25 | 0.5;
  /** One chord per bar. */
  chords: string[];
  /** One string per bar, eight eighth-notes each. "." holds the note, "-" rests. */
  lead: string[];
  /** Sixteen steps: k = kick, s = snare, h = hat. */
  drums: string;
  /** Eight eighth-notes: 1 = root, 8 = octave, 5 = fifth. */
  bass: string;
}

export const SONGS: Record<Track, Song> = {
  menu: {
    bpm: 104,
    duty: 0.5,
    chords: ["C", "Am", "F", "G", "C", "Am", "F", "G"],
    lead: [
      "E5 . G5 . C6 . B5 G5",
      "A5 . . E5 . . C5 .",
      "F5 . A5 . C6 . A5 F5",
      "G5 . . . D5 . . .",
      "E5 . G5 . C6 . D6 E6",
      "C6 . . A5 . . E5 .",
      "F5 A5 C6 . A5 . F5 .",
      "G5 . B5 . D6 . - -",
    ],
    drums: "k---h---s---h-h-",
    bass: "1-5-1-5-",
  },
  game: {
    bpm: 142,
    duty: 0.25,
    chords: ["Am", "F", "C", "G", "Am", "F", "G", "E", "F", "G", "Am", "Am", "F", "G", "E", "E"],
    lead: [
      "A5 - E5 A5 B5 C6 B5 A5",
      "C6 . A5 . F5 . A5 -",
      "G5 - E5 G5 A5 G5 E5 C5",
      "D5 . . . B4 D5 G5 -",
      "A5 - E5 A5 B5 C6 D6 C6",
      "C6 . A5 . F5 A5 C6 .",
      "B5 A5 G5 B5 D6 . B5 .",
      "E5 . G#5 . B5 . E6 .",
      "A5 . . C6 . . A5 F5",
      "B5 . . D6 . . B5 G5",
      "C6 . B5 . A5 . E5 .",
      "A5 . . . - - E5 G5",
      "A5 . . C6 . . F6 E6",
      "D6 . B5 . G5 . B5 .",
      "E6 . D6 . B5 . G#5 .",
      "E5 G#5 B5 D6 E6 - E5 -",
    ],
    drums: "k-h-s-h-k-k-s-hh",
    bass: "11811581",
  },
};

const SEMITONES: Record<string, number> = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };

/** "A4" is 440 Hz. */
export function pitch(note: string): number {
  const m = /^([A-G]#?)(\d)$/.exec(note);
  if (!m) throw new Error(`Bad note: ${note}`);
  return 440 * 2 ** ((SEMITONES[m[1]] - 9) / 12 + Number(m[2]) - 4);
}

/** Root, third and fifth of a chord such as "C" or "Am", in octave 4. */
function triad(chord: string): number[] {
  const minor = chord.endsWith("m");
  const root = pitch(`${minor ? chord.slice(0, -1) : chord}4`);
  return [0, minor ? 3 : 4, 7].map((n) => root * 2 ** (n / 12));
}

const DRUMS: Record<string, { clock: number; len: number; vol: number; env: number; metallic?: boolean }> = {
  k: { clock: 1800, len: 0.09, vol: 10, env: 1 },
  s: { clock: 14000, len: 0.12, vol: 8, env: 1 },
  h: { clock: 60000, len: 0.03, vol: 4, env: 1, metallic: true },
};

export function songSeconds(song: Song) {
  return (song.lead.length * 4 * 60) / song.bpm;
}

export function arrange(song: Song): Voice[] {
  const eighth = 30 / song.bpm;
  const sixteenth = eighth / 2;
  const voices: Voice[] = [];

  song.lead.forEach((bar, b) => {
    const start = b * eighth * 8;
    const chord = triad(song.chords[b]);

    const steps = bar.split(" ");
    steps.forEach((note, i) => {
      if (note === "." || note === "-") return;
      let n = 1;
      while (steps[i + n] === ".") n++;
      // A sliver of silence between notes keeps repeats distinct.
      voices.push({ ch: "pulse", hz: pitch(note), duty: song.duty, at: start + i * eighth, len: n * eighth * 0.92, vol: 11, env: 4 });
    });

    for (let i = 0; i < 16; i++) {
      voices.push({ ch: "pulse", hz: chord[[0, 1, 2, 1][i % 4]], duty: 0.125, at: start + i * sixteenth, len: sixteenth * 0.8, vol: 4, env: 3 });
      const drum = DRUMS[song.drums[i]];
      if (drum) voices.push({ ch: "noise", at: start + i * sixteenth, ...drum });
    }

    [...song.bass].forEach((step, i) => {
      if (step === "-") return;
      const hz = chord[step === "5" ? 2 : 0] * (step === "8" ? 0.5 : 0.25);
      voices.push({ ch: "wave", hz, at: start + i * eighth, len: eighth * 0.85, vol: 13 });
    });
  });
  return voices;
}

/** Renders a loop in short slices so it never blocks a frame for long. */
export async function renderTrack(track: Track): Promise<Float32Array<ArrayBuffer>> {
  const song = SONGS[track];
  const out = new Float32Array(Math.round(songSeconds(song) * MUSIC_RATE));
  let sliceStart = performance.now();
  for (const v of arrange(song)) {
    addVoice(out, MUSIC_RATE, v, 2);
    if (performance.now() - sliceStart > 6) {
      await new Promise((r) => setTimeout(r, 0));
      sliceStart = performance.now();
    }
  }
  dcFilter(out, MUSIC_RATE);
  return out;
}
