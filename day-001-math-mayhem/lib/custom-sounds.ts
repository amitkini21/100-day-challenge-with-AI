import { readdirSync } from "node:fs";
import { join } from "node:path";

import { SOUND_EVENTS, type CustomSounds } from "@/lib/game-sounds";

const FORMATS = ["mp3", "wav", "ogg", "m4a"];

/** Server only: finds files such as public/sounds/epidemic/correct.mp3. */
export function findCustomSounds(): CustomSounds {
  let files: string[];
  try {
    files = readdirSync(join(process.cwd(), "public", "sounds", "epidemic"));
  } catch {
    return {};
  }
  const found: CustomSounds = {};
  for (const event of SOUND_EVENTS) {
    const file = FORMATS.map((ext) => `${event}.${ext}`).find((name) => files.includes(name));
    if (file) found[event] = `/sounds/epidemic/${file}`;
  }
  return found;
}
