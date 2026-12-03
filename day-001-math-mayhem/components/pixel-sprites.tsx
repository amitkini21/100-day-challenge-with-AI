import type { Mode } from "@/lib/game";

/** Pixel art drawn as <rect> grids: one string per row, one character per pixel. */
function Sprite({
  rows,
  palette,
  size = 4,
  mirror,
  className,
}: {
  rows: string[];
  palette: Record<string, string>;
  size?: number;
  /** Rows hold the left half only; the right half is mirrored. */
  mirror?: boolean;
  className?: string;
}) {
  const full = mirror ? rows.map((r) => r + [...r].reverse().join("")) : rows;
  const w = full[0].length;
  const h = full.length;
  return (
    <svg
      width={w * size}
      height={h * size}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {full.flatMap((row, y) =>
        [...row].map((c, x) =>
          palette[c] ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={palette[c]} /> : null,
        ),
      )}
    </svg>
  );
}

const HEART = [".aa.", "abba", "abbb", "abbb", ".abb", "..ab", "...a"];

export const PixelHeart = ({ full, size = 3 }: { full: boolean; size?: number }) => (
  <Sprite
    rows={HEART}
    mirror
    size={size}
    palette={full ? { a: "#9f1239", b: "#fb3b6c" } : { a: "#4c3a7a", b: "#241852" }}
  />
);

const HERO = [
  "...bbbb...",
  "..bbbbbb..",
  "..bsksks..",
  "..bsksks..",
  "..ssssss..",
  "...rrrr..y",
  "..rrrrrryy",
  "..srrrrsy.",
  "...bbbb...",
  "...k..k...",
];

export const PixelHero = ({ size = 5, className }: { size?: number; className?: string }) => (
  <Sprite
    rows={HERO}
    size={size}
    className={className}
    palette={{ b: "#38bdf8", s: "#fed7aa", k: "#0f172a", r: "#f43f5e", y: "#fde047" }}
  />
);

const MONSTERS: Record<Mode, { rows: string[]; palette: Record<string, string> }> = {
  easy: {
    rows: ["....gg", "..gggg", ".ggggg", ".ggwkg", "gggwkg", "gggggg", "gggggk", "gggggg", ".ggggg"],
    palette: { g: "#4ade80", w: "#ffffff", k: "#052e16" },
  },
  medium: {
    rows: ["....oo", "..oooo", ".ooooo", ".owwoo", "oowkoo", "oooooo", "ooookk", "oooooo", "oooooo", "oo.oo."],
    palette: { o: "#fbbf24", w: "#ffffff", k: "#451a03" },
  },
  hard: {
    rows: ["rr....", ".rr...", ".rrrrr", "rrrrrr", "rryyrr", "rrykrr", "rrrrrr", ".rkwkw", ".rwkwk", "..rrrr"],
    palette: { r: "#f43f5e", y: "#fde047", k: "#2a0612", w: "#ffffff" },
  },
};

export const PixelMonster = ({ mode, size = 5, className }: { mode: Mode; size?: number; className?: string }) => (
  <Sprite {...MONSTERS[mode]} mirror size={size} className={className} />
);
