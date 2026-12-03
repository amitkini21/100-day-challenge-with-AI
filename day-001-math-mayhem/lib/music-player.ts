import { getAudioContext } from "@/components/ui/sensory-ui/config/engine";
import { MUSIC_RATE, renderTrack, type Track } from "@/lib/music";

/** Music sits under the sound effects. */
export const MUSIC_VOLUME = 0.16;
const FADE = 0.03;

interface Wanted {
  track: Track | null;
  /** Playback speed. Faster is also higher pitched. */
  rate: number;
  paused: boolean;
}

interface Playing {
  track: Track;
  ctx: AudioContext;
  source: AudioBufferSourceNode;
  gain: GainNode;
  rate: number;
  /** Position in the loop at time `since`. */
  position: number;
  since: number;
}

const buffers = new Map<Track, Promise<AudioBuffer>>();
const ready = new Map<Track, AudioBuffer>();

let wanted: Wanted = { track: null, rate: 1, paused: false };
let playing: Playing | null = null;
let held: { track: Track; position: number } | null = null;
/** Browsers only allow audio after a click or key press. */
let unlocked = false;

function load(track: Track) {
  let p = buffers.get(track);
  if (!p) {
    p = renderTrack(track).then((samples) => {
      const buffer = new AudioBuffer({ length: samples.length, sampleRate: MUSIC_RATE });
      buffer.copyToChannel(samples, 0);
      ready.set(track, buffer);
      return buffer;
    });
    buffers.set(track, p);
  }
  return p;
}

function positionOf(p: Playing) {
  return (p.position + (p.ctx.currentTime - p.since) * p.rate) % (p.source.buffer?.duration ?? 1);
}

function stop() {
  if (!playing) return;
  const { ctx, source, gain } = playing;
  if (ctx.state !== "closed") {
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3);
    source.stop(ctx.currentTime + FADE);
  }
  playing = null;
}

function apply() {
  const { track, rate, paused } = wanted;

  if (playing && (track !== playing.track || paused || playing.ctx.state === "closed")) {
    held = paused && track === playing.track ? { track, position: positionOf(playing) } : null;
    stop();
  }
  if (!track) held = null;
  if (!track || paused || !unlocked) return;

  const buffer = ready.get(track);
  if (!buffer) {
    void load(track).then(apply);
    return;
  }

  if (!playing) {
    const ctx = getAudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    const position = held?.track === track ? held.position : 0;
    held = null;
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.setTargetAtTime(MUSIC_VOLUME, ctx.currentTime, FADE);
    source.connect(gain).connect(ctx.destination);
    source.start(0, position);
    playing = { track, ctx, source, gain, rate, position, since: ctx.currentTime };
  } else if (playing.rate !== rate) {
    playing.position = positionOf(playing);
    playing.since = playing.ctx.currentTime;
    playing.rate = rate;
    playing.source.playbackRate.value = rate;
  }
}

export const music = {
  set(next: Wanted) {
    wanted = next;
    apply();
  },
  /** Call from a click or key press. */
  unlock() {
    if (unlocked) return;
    unlocked = true;
    apply();
  },
  /** Renders both loops ahead of time. */
  prepare() {
    void load("menu").then(() => load("game"));
  },
  /** Dips the music briefly so a sound effect cuts through. */
  duck(seconds: number) {
    if (!playing || playing.ctx.state === "closed") return;
    const { gain, ctx } = playing;
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(MUSIC_VOLUME * 0.35, t, 0.01);
    gain.gain.setTargetAtTime(MUSIC_VOLUME, t + seconds, 0.06);
  },
};
