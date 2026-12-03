"use client";

import { useCallback } from "react";

import { decodeAudioData, getAudioContext, playSound as enginePlay, type SoundSynthesizer } from "@/components/ui/sensory-ui/config/engine";
import { useSensoryUI } from "@/components/ui/sensory-ui/config/provider";
import type { SoundRole } from "@/components/ui/sensory-ui/config/sound-roles";
import { EVENT_ROLE, SOUND_EVENTS, SOUND_THEME, type CustomSounds, type SoundEvent } from "@/lib/game-sounds";
import { renderTune } from "@/lib/gameboy";
import { music } from "@/lib/music-player";

const buffers = new Map<SoundEvent, AudioBuffer>();

/** Renders an event once, then reuses it. */
function gameboyBuffer(ctx: AudioContext, event: SoundEvent) {
  let buffer = buffers.get(event);
  if (!buffer || buffer.sampleRate !== ctx.sampleRate) {
    const samples = renderTune(event, ctx.sampleRate);
    buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    buffers.set(event, buffer);
  }
  return buffer;
}

/** A sensory-ui synthesizer that plays a Game Boy tune. */
const gameboySynth =
  (event: SoundEvent): SoundSynthesizer =>
  (ctx, { volume = 1, playbackRate = 1, onEnd }) => {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = gameboyBuffer(ctx, event);
    source.playbackRate.value = playbackRate;
    gain.gain.value = volume;
    source.connect(gain).connect(ctx.destination);
    source.onended = () => onEnd?.();
    source.start();
    return { stop: () => source.stop() };
  };

export function useGameSound(custom: CustomSounds) {
  const { playSound, enabled, volume } = useSensoryUI();

  /** Plays the custom file for an event, or the theme's sound if there is none or it fails. */
  const play = useCallback(
    async (event: SoundEvent) => {
      if (event !== "key") music.duck(0.3);
      const file = custom[event];
      // sensory-ui plays paths starting with "/" as audio files.
      if (file && (await playSound(file as SoundRole))) return;
      if (SOUND_THEME !== "gameboy") await playSound(EVENT_ROLE[event]);
      else if (enabled) await enginePlay(gameboySynth(event), { volume }).catch(() => {});
    },
    [custom, enabled, playSound, volume],
  );

  /** Prepares sounds ahead of time. Call from a click or key press. */
  const preload = useCallback(() => {
    for (const file of Object.values(custom)) decodeAudioData(file).catch(() => {});
    if (SOUND_THEME === "gameboy") for (const event of SOUND_EVENTS) gameboyBuffer(getAudioContext(), event);
  }, [custom]);

  return { play, preload };
}
