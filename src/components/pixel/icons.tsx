// 16x16 pixel icons (docs/PIXEL_ART.md §1): drawn as pixel maps, rendered as
// one <rect> per horizontal run, crispEdges, filled with currentColor.

type Map16 = string[];

const MAPS = {
  check: [
    "................",
    "................",
    "................",
    ".............##.",
    "............###.",
    "...........###..",
    "..........###...",
    ".##......###....",
    ".###....###.....",
    "..###..###......",
    "...######.......",
    "....####........",
    ".....##.........",
    "................",
    "................",
    "................",
  ],
  x: [
    "................",
    "................",
    "..##........##..",
    "..###......###..",
    "...###....###...",
    "....###..###....",
    ".....######.....",
    "......####......",
    "......####......",
    ".....######.....",
    "....###..###....",
    "...###....###...",
    "..###......###..",
    "..##........##..",
    "................",
    "................",
  ],
  crown: [
    "................",
    "................",
    "................",
    ".#.....##.....#.",
    ".##....##....##.",
    ".##...####...##.",
    ".###..####..###.",
    ".####.####.####.",
    ".##############.",
    ".##############.",
    ".##############.",
    ".##############.",
    "................",
    "..############..",
    "..############..",
    "................",
  ],
  star: [
    "................",
    ".......##.......",
    ".......##.......",
    "......####......",
    "......####......",
    ".##############.",
    "..############..",
    "...##########...",
    "....########....",
    "....########....",
    "...####..####...",
    "...###....###...",
    "..###......###..",
    "..##........##..",
    "................",
    "................",
  ],
  timer: [
    "......####......",
    ".......##.......",
    "....########....",
    "...##......##...",
    "..##...##...##..",
    "..#....##....#..",
    ".##....##....##.",
    ".##....####..##.",
    ".##..........##.",
    ".##..........##.",
    "..#..........#..",
    "..##........##..",
    "...##......##...",
    "....########....",
    "................",
    "................",
  ],
  lock: [
    "................",
    ".....######.....",
    "....##....##....",
    "...##......##...",
    "...##......##...",
    "...##......##...",
    "..############..",
    "..############..",
    "..#####..#####..",
    "..#####..#####..",
    "..#####..#####..",
    "..############..",
    "..############..",
    "..############..",
    "................",
    "................",
  ],
  play: [
    "................",
    "..##............",
    "..####..........",
    "..######........",
    "..########......",
    "..##########....",
    "..############..",
    "..############..",
    "..##########....",
    "..########......",
    "..######........",
    "..####..........",
    "..##............",
    "................",
    "................",
    "................",
  ],
  pause: [
    "................",
    "................",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "..####....####..",
    "................",
    "................",
  ],
  volume: [
    "................",
    "................",
    ".......#........",
    "......##....#...",
    ".....###.....#..",
    "....####..#...#.",
    ".#######...#..#.",
    ".#######...#..#.",
    ".#######...#..#.",
    ".#######...#..#.",
    "....####..#...#.",
    ".....###.....#..",
    "......##....#...",
    ".......#........",
    "................",
    "................",
  ],
  users: [
    "................",
    "....###.........",
    "...#####...###..",
    "...#####..#####.",
    "...#####..#####.",
    "....###...#####.",
    "...........###..",
    "..#######..####.",
    ".#########.#####",
    ".#########.#####",
    ".#########.#####",
    ".#########......",
    ".#########......",
    "................",
    "................",
    "................",
  ],
  trophy: [
    "................",
    "...##########...",
    ".##############.",
    ".#.##########.#.",
    ".#.##########.#.",
    "..#.########.#..",
    "...##########...",
    ".....######.....",
    "......####......",
    ".......##.......",
    ".......##.......",
    "......####......",
    "....########....",
    "....########....",
    "................",
    "................",
  ],
  arrowUp: [
    "................",
    ".......##.......",
    "......####......",
    ".....######.....",
    "....########....",
    "...##########...",
    "..############..",
    "......####......",
    "......####......",
    "......####......",
    "......####......",
    "......####......",
    "......####......",
    "......####......",
    "................",
    "................",
  ],
} satisfies Record<string, Map16>;

const flipV = (m: Map16) => [...m].reverse();
const transpose = (m: Map16) => m.map((_, x) => m.map((row) => row[x]).join(""));
const arrowLeft = transpose(MAPS.arrowUp);
const ALL = {
  ...MAPS,
  arrowDown: flipV(MAPS.arrowUp),
  arrowLeft,
  arrowRight: arrowLeft.map((row) => [...row].reverse().join("")),
};
export type PixelIconName = keyof typeof ALL;

// one rect per horizontal run of '#'
function runs(map: Map16) {
  const rects: { x: number; y: number; w: number }[] = [];
  map.forEach((row, y) => {
    for (const m of row.matchAll(/#+/g)) rects.push({ x: m.index, y, w: m[0].length });
  });
  return rects;
}
// 1 px outline ring: empty cells touching a filled cell (4-neighbour)
const outlineOf = (m: Map16) =>
  m.map((row, y) =>
    [...row]
      .map((c, x) => (c === "#" ? "." : [m[y - 1]?.[x], m[y + 1]?.[x], row[x - 1], row[x + 1]].includes("#") ? "#" : "."))
      .join("")
  );
const RUNS = Object.fromEntries(Object.entries(ALL).map(([k, v]) => [k, runs(v)])) as Record<PixelIconName, ReturnType<typeof runs>>;
const OUTLINE_RUNS = Object.fromEntries(Object.entries(ALL).map(([k, v]) => [k, runs(outlineOf(v))])) as typeof RUNS;

export function PixelIcon({
  name,
  size = 32,
  className,
  style,
  title,
  outline,
}: {
  name: PixelIconName;
  /** optional 1 px outline colour drawn around the glyph */
  outline?: string;
  /** CSS px; use a multiple of 16 for clean pixels */
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      fill="currentColor"
      className={className}
      style={style}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title && <title>{title}</title>}
      {outline &&
        OUTLINE_RUNS[name].map((r) => (
          <rect key={`o${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={outline} />
        ))}
      {RUNS[name].map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} />
      ))}
    </svg>
  );
}

type IconProps = Omit<React.ComponentProps<typeof PixelIcon>, "name">;
export const IconCheck = (p: IconProps) => <PixelIcon name="check" {...p} />;
export const IconX = (p: IconProps) => <PixelIcon name="x" {...p} />;
export const IconCrown = (p: IconProps) => <PixelIcon name="crown" {...p} />;
export const IconStar = (p: IconProps) => <PixelIcon name="star" {...p} />;
export const IconTimer = (p: IconProps) => <PixelIcon name="timer" {...p} />;
export const IconLock = (p: IconProps) => <PixelIcon name="lock" {...p} />;
export const IconPlay = (p: IconProps) => <PixelIcon name="play" {...p} />;
export const IconPause = (p: IconProps) => <PixelIcon name="pause" {...p} />;
export const IconVolume = (p: IconProps) => <PixelIcon name="volume" {...p} />;
export const IconUsers = (p: IconProps) => <PixelIcon name="users" {...p} />;
export const IconTrophy = (p: IconProps) => <PixelIcon name="trophy" {...p} />;
export const IconArrowUp = (p: IconProps) => <PixelIcon name="arrowUp" {...p} />;
export const IconArrowDown = (p: IconProps) => <PixelIcon name="arrowDown" {...p} />;
export const IconArrowLeft = (p: IconProps) => <PixelIcon name="arrowLeft" {...p} />;
export const IconArrowRight = (p: IconProps) => <PixelIcon name="arrowRight" {...p} />;
export const PIXEL_ICON_NAMES = Object.keys(ALL) as PixelIconName[];
