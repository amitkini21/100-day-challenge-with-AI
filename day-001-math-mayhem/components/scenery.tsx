/** Synthwave arcade backdrop: stars, striped sun, scrolling grid floor, drifting maths symbols. */

function random(seed: number) {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

// Seeded, so the server and the browser draw the same sky.
const rnd = random(2024);
const STARS = Array.from({ length: 50 }, () => ({
  left: `${(rnd() * 100).toFixed(2)}%`,
  top: `${(rnd() * 60).toFixed(2)}%`,
  size: rnd() > 0.8 ? 5 : 3,
  delay: `${(-rnd() * 2.4).toFixed(2)}s`,
}));
const SYMBOLS = ["+", "-", "×", "÷", "=", "7", "+", "×"].map((char, i) => ({
  char,
  left: `${4 + i * 12.5}%`,
  color: ["#ff4fd8", "#22d3ee", "#fde047", "#4ade80"][i % 4],
  size: `${(1.2 + rnd() * 1.4).toFixed(2)}rem`,
  duration: `${(16 + rnd() * 14).toFixed(1)}s`,
  delay: `${(-rnd() * 30).toFixed(1)}s`,
}));

export function Scenery() {
  return (
    <div aria-hidden="true" className="sky pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {STARS.map((s, i) => (
        <span
          key={i}
          className="absolute animate-twinkle bg-white"
          style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }}
        />
      ))}
      <div className="sun" />
      <div className="grid-floor"><div className="grid-lines" /></div>
      {SYMBOLS.map((s, i) => (
        <span
          key={i}
          className="retro absolute bottom-0 animate-rise"
          style={{ left: s.left, color: s.color, fontSize: s.size, animationDuration: s.duration, animationDelay: s.delay }}
        >
          {s.char}
        </span>
      ))}
    </div>
  );
}

export function Scanlines() {
  return <div aria-hidden="true" className="scanlines pointer-events-none fixed inset-0 z-50" />;
}
