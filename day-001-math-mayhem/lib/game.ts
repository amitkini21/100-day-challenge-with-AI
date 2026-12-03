/** Game rules for Math Mayhem. Pure: no React, no timers, no randomness in the reducer. */

export type Mode = "easy" | "medium" | "hard";
export type Op = "+" | "-" | "×" | "÷";

export interface Problem {
  a: number;
  b: number;
  op: Op;
  answer: number;
}

export interface ModeConfig {
  label: string;
  /** Seconds per question at level 1. */
  seconds: number;
  points: number;
  ops: Op[];
  blurb: string;
}

export const MODES: Mode[] = ["easy", "medium", "hard"];

export const MODE_CONFIG: Record<Mode, ModeConfig> = {
  easy: { label: "EASY", seconds: 5, points: 10, ops: ["+", "-"], blurb: "Small + and -" },
  medium: { label: "MEDIUM", seconds: 8, points: 20, ops: ["+", "-", "×"], blurb: "Bigger + - and ×" },
  hard: { label: "HARD", seconds: 12, points: 30, ops: ["+", "-", "×", "÷"], blurb: "Huge + - × and ÷" },
};

export const MAX_LIVES = 3;
export const SOLVES_PER_LEVEL = 5;
export const STREAK_FOR_LIFE = 10;
/** Seconds lost for a wrong answer, so mashing numbers does not pay off. */
export const WRONG_PENALTY = 0.5;
const MAX_INPUT = 4;

/* ----------------------------- problems ----------------------------- */

type Rng = () => number;
const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

function build(mode: Mode, rng: Rng): Problem {
  const ops = MODE_CONFIG[mode].ops;
  const op = ops[int(rng, 0, ops.length - 1)];
  const [lo, hi] = mode === "easy" ? [1, 10] : mode === "medium" ? [5, 50] : [20, 99];

  if (op === "+" || op === "-") {
    const x = int(rng, lo, hi);
    const y = int(rng, lo, hi);
    if (op === "+") return { a: x, b: y, op, answer: x + y };
    const a = Math.max(x, y);
    const b = Math.min(x, y);
    return { a, b, op, answer: a - b }; // never negative
  }
  const [tlo, thi] = mode === "medium" ? [2, 9] : [3, 12];
  const x = int(rng, tlo, thi);
  const y = int(rng, tlo, thi);
  return op === "×"
    ? { a: x, b: y, op, answer: x * y }
    : { a: x * y, b: x, op, answer: y }; // always a whole number
}

const same = (p: Problem, q: Problem) => p.a === q.a && p.b === q.b && p.op === q.op;

export function makeProblem(mode: Mode, previous?: Problem | null, rng: Rng = Math.random): Problem {
  let p = build(mode, rng);
  for (let i = 0; previous && same(p, previous) && i < 10; i++) p = build(mode, rng);
  return p;
}

/* ------------------------------ scoring ----------------------------- */

export const levelFor = (solved: number) => 1 + Math.floor(solved / SOLVES_PER_LEVEL);
/** Each level trims 6% off the clock, down to 60%. */
export const timeLimit = (mode: Mode, level: number) =>
  MODE_CONFIG[mode].seconds * Math.max(0.6, 1 - 0.06 * (level - 1));
export const comboFor = (streak: number) => Math.min(4, 1 + Math.floor(streak / 3));
export const pointsFor = (mode: Mode, timeLeft: number, streak: number) =>
  (MODE_CONFIG[mode].points + Math.ceil(timeLeft) * 2) * comboFor(streak);

/* ------------------------------- state ------------------------------ */

export type Status = "menu" | "countdown" | "playing" | "paused" | "correct" | "timeout" | "over";
export type FxKind = "none" | "count" | "go" | "key" | "correct" | "levelup" | "oneup" | "wrong" | "timeout" | "over" | "pause" | "resume" | "menu";

export interface GameState {
  status: Status;
  mode: Mode;
  count: number;
  problem: Problem | null;
  input: string;
  timeLeft: number;
  limit: number;
  lives: number;
  score: number;
  streak: number;
  bestStreak: number;
  solved: number;
  attempts: number;
  missed: Problem[];
  /** High score before this run, for the "new record" banner. */
  bestBefore: number;
  /** Latest event; `n` changes every time so the UI can replay effects. */
  fx: { n: number; kind: FxKind; text: string };
}

export type Action =
  | { type: "START"; mode: Mode; problem: Problem; best: number }
  | { type: "COUNT" }
  | { type: "DIGIT"; digit: string }
  | { type: "BACK" }
  | { type: "CLEAR" }
  | { type: "SUBMIT" }
  | { type: "TICK"; dt: number }
  | { type: "NEXT"; problem: Problem }
  | { type: "PAUSE" }
  | { type: "RESUME" }
  | { type: "MENU" };

export const INITIAL: GameState = {
  status: "menu",
  mode: "easy",
  count: 3,
  problem: null,
  input: "",
  timeLeft: 0,
  limit: 1,
  lives: MAX_LIVES,
  score: 0,
  streak: 0,
  bestStreak: 0,
  solved: 0,
  attempts: 0,
  missed: [],
  bestBefore: 0,
  fx: { n: 0, kind: "none", text: "" },
};

const fx = (s: GameState, kind: FxKind, text = "") => ({ n: s.fx.n + 1, kind, text });

function judge(s: GameState, input: string): GameState {
  if (!s.problem) return s;
  const attempts = s.attempts + 1;

  if (Number(input) !== s.problem.answer) {
    return {
      ...s,
      attempts,
      input: "",
      streak: 0,
      timeLeft: Math.max(0, s.timeLeft - WRONG_PENALTY),
      fx: fx(s, "wrong", `${input}? NOPE!`),
    };
  }

  const streak = s.streak + 1;
  const solved = s.solved + 1;
  const gained = pointsFor(s.mode, s.timeLeft, streak);
  const oneUp = streak % STREAK_FOR_LIFE === 0 && s.lives < MAX_LIVES;
  const levelUp = levelFor(solved) > levelFor(s.solved);
  return {
    ...s,
    status: "correct",
    input,
    attempts,
    solved,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
    score: s.score + gained,
    lives: oneUp ? s.lives + 1 : s.lives,
    fx: fx(s, oneUp ? "oneup" : levelUp ? "levelup" : "correct", `+${gained}`),
  };
}

export function reducer(s: GameState, action: Action): GameState {
  switch (action.type) {
    case "START":
      return {
        ...INITIAL,
        status: "countdown",
        mode: action.mode,
        problem: action.problem,
        bestBefore: action.best,
        limit: timeLimit(action.mode, 1),
        timeLeft: timeLimit(action.mode, 1),
        fx: fx(s, "count"),
      };
    case "COUNT":
      if (s.status !== "countdown") return s;
      return s.count > 1
        ? { ...s, count: s.count - 1, fx: fx(s, "count") }
        : { ...s, count: 0, status: "playing", fx: fx(s, "go", "GO!") };
    case "DIGIT": {
      if (s.status !== "playing" || !s.problem) return s;
      const input = (s.input === "0" ? "" : s.input) + action.digit;
      if (input.length > MAX_INPUT) return s;
      // Enough digits typed: check straight away, no Enter needed.
      if (input.length >= String(s.problem.answer).length) return judge(s, input);
      return { ...s, input, fx: fx(s, "key") };
    }
    case "BACK":
      return s.status === "playing" ? { ...s, input: s.input.slice(0, -1) } : s;
    case "CLEAR":
      return s.status === "playing" ? { ...s, input: "" } : s;
    case "SUBMIT":
      return s.status === "playing" && s.input !== "" ? judge(s, s.input) : s;
    case "TICK": {
      if (s.status !== "playing" || !s.problem) return s;
      const timeLeft = s.timeLeft - action.dt;
      if (timeLeft > 0) return { ...s, timeLeft };
      return {
        ...s,
        status: "timeout",
        timeLeft: 0,
        input: "",
        lives: s.lives - 1,
        streak: 0,
        missed: [...s.missed, s.problem],
        fx: fx(s, "timeout", "TIME UP!"),
      };
    }
    case "NEXT": {
      if (s.status !== "correct" && s.status !== "timeout") return s;
      if (s.lives <= 0) return { ...s, status: "over", fx: fx(s, "over") };
      const limit = timeLimit(s.mode, levelFor(s.solved));
      return { ...s, status: "playing", problem: action.problem, input: "", limit, timeLeft: limit };
    }
    case "PAUSE":
      return s.status === "playing" ? { ...s, status: "paused", fx: fx(s, "pause") } : s;
    case "RESUME":
      return s.status === "paused" ? { ...s, status: "playing", fx: fx(s, "resume") } : s;
    case "MENU":
      return { ...INITIAL, mode: s.mode, fx: fx(s, "menu") };
  }
}
