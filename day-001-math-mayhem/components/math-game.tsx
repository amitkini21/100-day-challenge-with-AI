"use client";

import { useCallback, useEffect, useReducer, useRef, type CSSProperties, type ReactNode } from "react";
import { Delete, Pause, Play } from "lucide-react";

import { Badge } from "@/components/ui/8bit/badge";
import { Button } from "@/components/ui/8bit/button";
import { Card, CardContent } from "@/components/ui/8bit/card";
import { Kbd } from "@/components/ui/8bit/kbd";
import { Label } from "@/components/ui/8bit/label";
import { Progress } from "@/components/ui/8bit/progress";
import { Switch } from "@/components/ui/8bit/switch";
import { PixelHeart, PixelHero, PixelMonster } from "@/components/pixel-sprites";
import {
  INITIAL,
  MAX_LIVES,
  MODES,
  MODE_CONFIG,
  comboFor,
  levelFor,
  makeProblem,
  reducer,
  type GameState,
  type Mode,
  type Problem,
} from "@/lib/game";
import type { CustomSounds } from "@/lib/game-sounds";
import { music } from "@/lib/music-player";
import { useGameSound } from "@/lib/use-game-sound";
import { useStored } from "@/lib/use-stored";
import { cn } from "@/lib/utils";

type Bests = Record<Mode, number>;
const NO_BESTS: Bests = { easy: 0, medium: 0, hard: 0 };

const MODE_STYLE: Record<Mode, { button: string; badge: string; text: string }> = {
  easy: {
    button: "bg-green-400 text-black hover:bg-green-300",
    badge: "bg-green-400 border-green-400 text-black",
    text: "text-green-400",
  },
  medium: {
    button: "bg-amber-400 text-black hover:bg-amber-300",
    badge: "bg-amber-400 border-amber-400 text-black",
    text: "text-amber-400",
  },
  hard: {
    button: "bg-rose-400 text-black hover:bg-rose-300",
    badge: "bg-rose-400 border-rose-400 text-black",
    text: "text-rose-400",
  },
};

/** Semitones added to the game music. */
const MODE_LIFT: Record<Mode, number> = { easy: 0, medium: 1, hard: 2 };

const TICK_MS = 50;
const CORRECT_MS = 450;
const TIMEOUT_MS = 1500;
const COUNT_MS = 700;

export function MathGame({ customSounds }: { customSounds: CustomSounds }) {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const [bests, setBests] = useStored<Bests>("mm:bests", NO_BESTS);
  const [sound, setSound] = useStored<boolean>("mm:sound", true);
  const [musicOn, setMusicOn] = useStored<boolean>("mm:music", true);
  const { play, preload } = useGameSound(customSounds);
  const { status, mode, problem, count, fx, score } = state;

  const start = useCallback(
    (m: Mode) => {
      preload();
      dispatch({ type: "START", mode: m, problem: makeProblem(m), best: bests[m] ?? 0 });
    },
    [bests, preload],
  );

  // Countdown, the per-question clock, and the short pauses between questions.
  useEffect(() => {
    if (status !== "countdown") return;
    const id = window.setTimeout(() => dispatch({ type: "COUNT" }), COUNT_MS);
    return () => window.clearTimeout(id);
  }, [status, count]);

  useEffect(() => {
    if (status !== "playing") return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      dispatch({ type: "TICK", dt: (now - last) / 1000 });
      last = now;
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [status]);

  useEffect(() => {
    if (status !== "correct" && status !== "timeout") return;
    const id = window.setTimeout(
      () => dispatch({ type: "NEXT", problem: makeProblem(mode, problem) }),
      status === "correct" ? CORRECT_MS : TIMEOUT_MS,
    );
    return () => window.clearTimeout(id);
  }, [status, mode, problem]);

  // Leaving the tab pauses the game instead of burning a life.
  useEffect(() => {
    const onHide = () => document.hidden && dispatch({ type: "PAUSE" });
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  useEffect(() => {
    if (status === "over" && score > (bests[mode] ?? 0)) setBests({ ...bests, [mode]: score });
  }, [status, score, mode, bests, setBests]);

  useEffect(() => {
    if (sound && fx.kind !== "none") void play(fx.kind);
    // Play once per event; toggling sound must not replay the last one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fx.n]);

  // Browsers block audio until the player clicks or presses a key.
  useEffect(() => {
    const unlock = () => music.unlock();
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    music.prepare();
    return () => {
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      music.set({ track: null, rate: 1, paused: false });
    };
  }, []);

  // Each level, and each harder mode, lifts the tune by a semitone, which also speeds it up.
  const level = levelFor(state.solved);
  useEffect(() => {
    const update = () => {
      const track = !musicOn || status === "countdown" || status === "over" ? null : status === "menu" ? "menu" : "game";
      const lift = status === "menu" ? 0 : MODE_LIFT[mode] + Math.min(5, level - 1);
      music.set({ track, rate: 2 ** (lift / 12), paused: status === "paused" || document.hidden });
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [status, mode, level, musicOn]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const onControl = !!(e.target as HTMLElement | null)?.closest("button, a, input");
      const key = e.key.toLowerCase();

      if (status === "menu") {
        const m = MODES[Number(key) - 1];
        if (m) start(m);
      } else if (status === "playing") {
        if (/^[0-9]$/.test(key)) dispatch({ type: "DIGIT", digit: key });
        else if (key === "backspace") dispatch({ type: "BACK" });
        else if (key === "enter" && !onControl) dispatch({ type: "SUBMIT" });
        else if (key === "escape" || key === "p") dispatch({ type: "PAUSE" });
      } else if (status === "paused") {
        if (key === "escape" || key === "p") dispatch({ type: "RESUME" });
        else if (key === "m") dispatch({ type: "MENU" });
      } else if (status === "over") {
        if (key === "r" || (key === "enter" && !onControl)) start(mode);
        else if (key === "m") dispatch({ type: "MENU" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, mode, start]);

  const settings = (
    <AudioSettings
      sound={sound}
      music={musicOn}
      onSound={(on) => {
        setSound(on);
        if (on) void play("correct");
      }}
      onMusic={setMusicOn}
    />
  );

  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-4 sm:gap-6">
      {status === "menu" ? (
        <Menu bests={bests} settings={settings} onStart={start} />
      ) : status === "over" ? (
        <GameOver state={state} onRetry={() => start(mode)} onMenu={() => dispatch({ type: "MENU" })} />
      ) : (
        <Playing state={state} dispatch={dispatch} settings={settings} />
      )}
    </div>
  );
}

/* -------------------------------- menu -------------------------------- */

function Menu({
  bests,
  settings,
  onStart,
}: {
  bests: Bests;
  settings: ReactNode;
  onStart: (m: Mode) => void;
}) {
  return (
    <>
      <header className="flex flex-col items-center gap-5 text-center">
        <h1 className="retro title-neon text-4xl leading-tight text-white sm:text-6xl">
          MATH
          <br />
          MAYHEM
        </h1>
        <p className="retro text-pop animate-blink text-[0.65rem] text-yellow-300 sm:text-xs">
          CHOOSE YOUR MONSTER
        </p>
      </header>

      <div className="flex w-full flex-col gap-5">
        {MODES.map((m, i) => {
          const cfg = MODE_CONFIG[m];
          return (
            <Card key={m}>
              <CardContent className="flex items-center gap-4 px-4 sm:gap-6 sm:px-6">
                <div className="flex w-[60px] shrink-0 justify-center">
                  <PixelMonster mode={m} className="animate-bob" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <h2 className={cn("text-sm sm:text-base", MODE_STYLE[m].text)}>{cfg.label}</h2>
                  <p className="text-[0.55rem] leading-relaxed text-muted-foreground sm:text-[0.6rem]">
                    {cfg.blurb}
                    <br />
                    {cfg.seconds} sec each
                  </p>
                  <p className="text-[0.55rem] text-yellow-300 sm:text-[0.6rem]">BEST {bests[m] ?? 0}</p>
                </div>
                <Button
                  onClick={() => onStart(m)}
                  className={cn("mr-1.5 text-xs", MODE_STYLE[m].button)}
                  aria-label={`Play ${cfg.label} (key ${i + 1})`}
                >
                  PLAY
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 bg-background/80 px-4 py-3">
        {settings}
        <p className="retro hidden text-[0.6rem] sm:block">
          <Kbd>1</Kbd> <Kbd>2</Kbd> <Kbd>3</Kbd> QUICK START
        </p>
      </div>
    </>
  );
}

function AudioSettings({
  sound,
  music: musicOn,
  onSound,
  onMusic,
}: {
  sound: boolean;
  music: boolean;
  onSound: (v: boolean) => void;
  onMusic: (v: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
      {[
        { id: "sound", label: "EFFECTS", checked: sound, onChange: onSound },
        { id: "music", label: "MUSIC", checked: musicOn, onChange: onMusic },
      ].map((s) => (
        <div key={s.id} className="flex items-center gap-4">
          <Label htmlFor={s.id} className="text-[0.6rem]">
            {s.label}
          </Label>
          <Switch id={s.id} checked={s.checked} onCheckedChange={s.onChange} />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------- playing ------------------------------- */

function Playing({
  state,
  dispatch,
  settings,
}: {
  state: GameState;
  settings: ReactNode;
  dispatch: (a: Parameters<typeof reducer>[1]) => void;
}) {
  const { status, mode, problem, input, timeLeft, limit, lives, score, streak, solved, fx, count } = state;
  const fraction = Math.max(0, timeLeft / limit);
  const combo = comboFor(streak);
  const hidden = status === "countdown" || status === "paused";
  const danger = fraction < 0.35;
  const good = fx.kind === "correct" || fx.kind === "levelup" || fx.kind === "oneup";
  const shakeRef = useRef<HTMLDivElement>(null);

  // Animated imperatively so the card shakes without remounting its contents.
  useEffect(() => {
    if (fx.kind !== "wrong" && fx.kind !== "timeout") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    shakeRef.current?.animate(
      [0, -10, 10, -10, 10, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 350, easing: "steps(6)" },
    );
  }, [fx.n, fx.kind]);

  const barColor = fraction > 0.6 ? "bg-green-400" : danger ? "bg-rose-500" : "bg-amber-400";

  return (
    <>
      {/* HUD */}
      <div className="retro flex w-full items-center justify-between gap-3 bg-background/80 p-3 text-[0.6rem] sm:text-xs">
        <div className="flex gap-1.5" role="img" aria-label={`${lives} of ${MAX_LIVES} lives`}>
          {Array.from({ length: MAX_LIVES }, (_, i) => (
            <PixelHeart key={i} full={i < lives} />
          ))}
        </div>
        <span className="text-base text-yellow-300 sm:text-xl">{String(score).padStart(5, "0")}</span>
        <div className="flex items-center gap-3">
          <span className="text-cyan-300">LV{levelFor(solved)}</span>
          <Button
            size="icon"
            variant="secondary"
            aria-label={status === "paused" ? "Resume" : "Pause"}
            disabled={status !== "playing" && status !== "paused"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => dispatch({ type: status === "paused" ? "RESUME" : "PAUSE" })}
          >
            {status === "paused" ? <Play className="size-4" /> : <Pause className="size-4" />}
          </Button>
        </div>
      </div>

      <div ref={shakeRef} className="w-full">
        <Card className="overflow-visible py-3 sm:py-6">
          <CardContent className="relative flex flex-col gap-3 px-4 sm:gap-5 sm:px-6">
            <div className="flex items-center justify-between">
              <Badge className={cn(MODE_STYLE[mode].badge, "text-[0.6rem]")}>{MODE_CONFIG[mode].label}</Badge>
              {combo > 1 && (
                <span key={combo} className="text-pop animate-slam text-xs text-pink-400 sm:text-sm">
                  COMBO x{combo}
                </span>
              )}
            </div>

            {/* The monster closes in as the clock runs out. */}
            <div className="relative h-16 border-b-4 border-dashed border-cyan-400/60">
              <div className={cn("absolute bottom-0 left-0 z-10", status === "timeout" && "animate-blink")}>
                <PixelHero />
              </div>
              <div
                className="absolute bottom-0"
                style={{ left: `calc(52px + (100% - 112px) * ${status === "countdown" ? 1 : fraction})` }}
              >
                {status === "correct" ? (
                  <Burst key={fx.n} />
                ) : (
                  <PixelMonster mode={mode} className={cn("animate-bob", danger && "[animation-duration:0.4s]")} />
                )}
              </div>
              {/* Event text */}
              {!hidden && fx.text && (
                <p
                  key={fx.n}
                  role="status"
                  className={cn(
                    "text-pop pointer-events-none absolute top-5 left-1/2 z-20 animate-float-up text-sm whitespace-nowrap sm:text-lg",
                    good ? "text-green-300" : fx.kind === "go" ? "text-yellow-300" : "text-rose-400",
                  )}
                >
                  {fx.kind === "levelup" ? "LEVEL UP! " : fx.kind === "oneup" ? "1UP! " : ""}
                  {fx.text}
                </p>
              )}
            </div>

            <Progress
              value={fraction * 100}
              variant="retro"
              progressBg={barColor}
              className="h-5"
              aria-label="Time left"
            />

            {/* Problem */}
            <div className="relative flex min-h-32 flex-col items-center justify-center gap-3 sm:min-h-36 sm:gap-5">
              {status === "countdown" ? (
                <p key={count} className="text-pop animate-slam text-6xl text-yellow-300">{count}</p>
              ) : status === "paused" ? (
                <div className="flex flex-col items-center gap-6 py-2">
                  <p className="animate-blink text-xl text-cyan-300">PAUSED</p>
                  {settings}
                  <div className="flex flex-wrap justify-center gap-5">
                    <Button onClick={() => dispatch({ type: "RESUME" })} className="text-xs">RESUME</Button>
                    <Button variant="secondary" onClick={() => dispatch({ type: "MENU" })} className="text-xs">QUIT</Button>
                  </div>
                </div>
              ) : (
                problem && (
                  <>
                    <p
                      key={`${problem.a}${problem.op}${problem.b}`}
                      className="text-pop animate-slam text-center text-3xl whitespace-nowrap sm:text-5xl"
                      aria-live="polite"
                    >
                      {problem.a} <span className={MODE_STYLE[mode].text}>{problem.op}</span> {problem.b}
                    </p>
                    <p
                      className={cn(
                        "flex h-14 min-w-32 items-center justify-center border-4 px-4 text-2xl sm:text-3xl",
                        status === "correct"
                          ? "border-green-400 bg-green-400 text-black"
                          : status === "timeout"
                            ? "border-rose-400 bg-rose-400 text-black"
                            : "border-dashed border-foreground/60",
                      )}
                      aria-label="Your answer"
                    >
                      {status === "timeout" ? problem.answer : input || <span className="animate-blink">_</span>}
                    </p>
                  </>
                )
              )}
            </div>

            {(good || fx.kind === "wrong" || fx.kind === "timeout") && (
              <div
                key={`flash-${fx.n}`}
                aria-hidden="true"
                className={cn("pointer-events-none absolute -inset-y-3 inset-x-0 animate-flash sm:-inset-y-6", good ? "bg-green-400" : "bg-rose-500")}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <Keypad disabled={status !== "playing"} dispatch={dispatch} />
    </>
  );
}

function Keypad({
  disabled,
  dispatch,
}: {
  disabled: boolean;
  dispatch: (a: Parameters<typeof reducer>[1]) => void;
}) {
  const key = (label: ReactNode, onClick: () => void, aria: string, className?: string) => (
    <Button
      key={aria}
      aria-label={aria}
      // aria-disabled keeps the pad from flickering between questions; the reducer ignores the presses.
      aria-disabled={disabled}
      tabIndex={-1}
      // Keep focus off the pad so Enter never re-presses a digit.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("h-9 w-full touch-manipulation sm:h-11 text-base", className ?? "bg-secondary text-secondary-foreground hover:bg-secondary/80")}
    >
      {label}
    </Button>
  );
  return (
    <div className="grid w-full max-w-xs grid-cols-3 gap-x-5 gap-y-4 px-1.5">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) =>
        key(d, () => dispatch({ type: "DIGIT", digit: d }), d),
      )}
      {key("C", () => dispatch({ type: "CLEAR" }), "Clear", "bg-rose-400 text-black hover:bg-rose-300")}
      {key("0", () => dispatch({ type: "DIGIT", digit: "0" }), "0")}
      {key(<Delete className="size-5" />, () => dispatch({ type: "BACK" }), "Backspace", "bg-amber-400 text-black hover:bg-amber-300")}
    </div>
  );
}

const BURST_COLORS = ["#fde047", "#ff4fd8", "#22d3ee", "#4ade80"];

function Burst() {
  return (
    <div className="relative size-14">
      {Array.from({ length: 16 }, (_, i) => {
        const angle = (i / 16) * Math.PI * 2;
        const r = i % 2 ? 64 : 40;
        return (
          <span
            key={i}
            className="absolute top-1/2 left-1/2 size-2 animate-burst"
            style={
              {
                backgroundColor: BURST_COLORS[i % 4],
                "--dx": `${Math.round(Math.cos(angle) * r)}px`,
                "--dy": `${Math.round(Math.sin(angle) * r)}px`,
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/* ------------------------------ game over ------------------------------ */

function GameOver({ state, onRetry, onMenu }: { state: GameState; onRetry: () => void; onMenu: () => void }) {
  const { mode, score, solved, attempts, bestStreak, missed, bestBefore } = state;
  const record = score > bestBefore;
  const accuracy = attempts ? Math.round((solved / attempts) * 100) : 0;
  const rows: [string, string | number][] = [
    ["SOLVED", solved],
    ["ACCURACY", `${accuracy}%`],
    ["BEST STREAK", bestStreak],
    ["LEVEL", levelFor(solved)],
  ];
  return (
    <>
      <h1 className="retro title-neon animate-slam text-center text-3xl text-white sm:text-5xl">GAME OVER</h1>
      <Card className="w-full">
        <CardContent className="flex flex-col items-center gap-6 px-4 sm:px-6">
          <PixelMonster mode={mode} size={7} className="animate-bob" />
          <div className="flex flex-col items-center gap-3 text-center">
            <Badge className={cn(MODE_STYLE[mode].badge, "text-[0.6rem]")}>{MODE_CONFIG[mode].label}</Badge>
            <p className="text-pop text-4xl text-yellow-300 sm:text-5xl">{score}</p>
            <p className={cn("text-[0.65rem]", record ? "animate-blink text-green-300" : "text-muted-foreground")}>
              {record ? "NEW HIGH SCORE!" : `BEST ${bestBefore}`}
            </p>
          </div>

          <dl className="flex w-full max-w-sm flex-col gap-3 text-[0.65rem] sm:text-xs">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between border-b-4 border-dotted border-foreground/20 pb-2">
                <dt className="text-muted-foreground">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          {missed.length > 0 && (
            <div className="flex flex-col items-center gap-3">
              <p className="text-[0.6rem] text-rose-400">THE ONES THAT GOT AWAY</p>
              <ul className="flex flex-col items-center gap-2 text-xs">
                {missed.map((p: Problem, i) => (
                  <li key={i}>
                    {p.a} {p.op} {p.b} = <span className="text-green-300">{p.answer}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-6">
            <Button onClick={onRetry} className={cn("text-xs", MODE_STYLE[mode].button)}>PLAY AGAIN</Button>
            <Button variant="secondary" onClick={onMenu} className="text-xs">MENU</Button>
          </div>
        </CardContent>
      </Card>
      <p className="retro hidden bg-background/80 px-4 py-3 text-[0.6rem] sm:block">
        <Kbd>R</Kbd> RETRY &nbsp; <Kbd>M</Kbd> MENU
      </p>
    </>
  );
}
