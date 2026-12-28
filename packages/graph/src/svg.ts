// The pieces of an SVG that images are drawn with. Nothing has an id, so that
// images can be put in one page without mixing.

const round = (value: number) => String(Math.round(value * 100) / 100);

/** A place in an image, in pixels from its top left. */
export type Pixel = readonly [x: number, y: number];

export const ink = "#222222";
/** Dark enough to photocopy, and light enough to stay behind a curve. */
export const gridColor = "#c4c9d1";

/** A box in an image, in pixels. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const escaped = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    // Characters XML has no way to write.
    .replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "");

/** An element with its attributes, leaving out those with no value. */
export function element(
  name: string,
  attributes: Readonly<Record<string, string | number | undefined>>,
  children = "",
): string {
  const written = Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => {
      const text = typeof value === "number" ? round(value) : escaped(value!);
      return ` ${key}="${text}"`;
    })
    .join("");
  return children
    ? `<${name}${written}>${children}</${name}>`
    : `<${name}${written}/>`;
}

/** The whole image. Its alt text goes with it, to be read in a page. */
export const image = (
  width: number,
  height: number,
  alt: string,
  children: readonly string[],
) =>
  element(
    "svg",
    {
      xmlns: "http://www.w3.org/2000/svg",
      width,
      height,
      viewBox: `0 0 ${round(width)} ${round(height)}`,
      role: "img",
      "aria-label": alt,
    },
    element("rect", { width, height, fill: "#ffffff" }) + children.join(""),
  );

/** How far `p` is from the line between `a` and `b`. */
export function distanceTo(
  [px, py]: Pixel,
  [ax, ay]: Pixel,
  [bx, by]: Pixel,
): number {
  const [dx, dy] = [bx - ax, by - ay];
  const along = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1);
  const t = Math.min(Math.max(along, 0), 1);
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** A line without the points that make no visible difference to it. */
export function simplified(points: readonly Pixel[], within = 0.04): Pixel[] {
  const kept = new Uint8Array(points.length);
  const left: [number, number][] = [[0, points.length - 1]];
  kept[0] = kept[points.length - 1] = 1;
  for (let span = left.pop(); span; span = left.pop()) {
    const [from, to] = span;
    let [furthest, at] = [within, -1];
    for (let i = from + 1; i < to; i++) {
      const away = distanceTo(points[i]!, points[from]!, points[to]!);
      if (away > furthest) [furthest, at] = [away, i];
    }
    if (at < 0) continue;
    kept[at] = 1;
    left.push([from, at], [at, to]);
  }
  return points.filter((_, i) => kept[i]);
}

/** A path through points. */
export const through = (points: readonly Pixel[], closed = false) =>
  points
    .map(([x, y], i) => `${i ? "L" : "M"}${round(x)} ${round(y)}`)
    .join("") + (closed ? "Z" : "");

/** A straight line's path. */
export const straight = (from: Pixel, to: Pixel) => through([from, to]);

/** An arrowhead with its point at `tip`, pointing the way `[dx, dy]` goes. */
export const arrowhead = ([x, y]: Pixel, [dx, dy]: Pixel) =>
  through(
    [
      [x, y],
      [x - 9 * dx - 4 * dy, y - 9 * dy + 4 * dx],
      [x - 9 * dx + 4 * dy, y - 9 * dy - 4 * dx],
    ],
    true,
  );

/** A dot, or an open circle where `fill` is white. */
export const circle = ([cx, cy]: Pixel, color: string, open = false, r = 4) =>
  element("circle", {
    cx,
    cy,
    r,
    fill: open ? "#ffffff" : color,
    stroke: color,
    "stroke-width": 2,
  });
