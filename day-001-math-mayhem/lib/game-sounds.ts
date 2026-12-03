import type { SensoryUIConfig } from "@/components/ui/sensory-ui/config/config";
import type { SoundPackName } from "@/components/ui/sensory-ui/config/registry";
import type { SoundRole } from "@/components/ui/sensory-ui/config/sound-roles";
import type { FxKind } from "@/lib/game";

export type SoundEvent = Exclude<FxKind, "none">;

/** Custom sound files found in public/sounds/epidemic, by event. */
export type CustomSounds = Partial<Record<SoundEvent, string>>;

/**
 * "gameboy" uses the sound-chip model in lib/gameboy.ts. Any sensory-ui pack
 * name works too: "arcade", "retro" (80s synth), "crisp", "soft", ...
 */
export const SOUND_THEME: "gameboy" | SoundPackName = "gameboy";

/** Which sensory-ui sound each game event plays when a sensory-ui pack is chosen. */
export const EVENT_ROLE: Record<SoundEvent, SoundRole> = {
  count: "notification.info",
  go: "navigation.forward",
  key: "interaction.tap",
  correct: "notification.success",
  levelup: "hero.milestone",
  oneup: "hero.complete",
  wrong: "notification.error",
  timeout: "notification.warning",
  over: "overlay.collapse",
  pause: "overlay.open",
  resume: "overlay.close",
  menu: "navigation.backward",
};

export const SOUND_EVENTS = Object.keys(EVENT_ROLE) as SoundEvent[];

export const SOUND_CONFIG: Partial<SensoryUIConfig> = {
  theme: SOUND_THEME,
  volume: 0.4,
  categories: { interaction: true, overlay: true, navigation: true, notification: true, hero: true },
  // The menu has its own sound switch, so reduced *motion* should not also mute the game.
  reducedMotion: "force-on",
};
