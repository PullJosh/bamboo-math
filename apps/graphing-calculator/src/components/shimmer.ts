// The shimmer that shows where a graph's points are dense without filling
// anything. The examples app has a copy of this file, for the math explorer,
// so that dense graphs look the same in both: change them together.
//
// A dense curve, as (−2)^x is on 2^x and −2^x, is drawn as specks twinkling
// along it, kept inside a mask of its band, over a very faint band.
//
// A dense region, as y < (−1)^x has below its two curves, is made of whole
// rays: each solution x gives every point of its column where its branch
// holds, starting at a point of its boundary curve. So each speck on a
// boundary curve, twinkling as on any dense curve, grows its ray into the
// region, as thick as the speck is wide. A faint tint shows the region's
// share of solutions. It's never filled: even where the share is highest,
// most columns have no value at all.

/** A dense curve on the canvas, as a polyline in its pixels. */
export interface ShimmerLine {
  readonly points: readonly (readonly [number, number])[];
  readonly color: string;
  /**
   * Whether it's dashed, as a boundary that isn't part of its region is. The
   * rays from it aren't.
   */
  readonly open?: boolean;
  /**
   * The dense region it bounds, by its index among the regions, and the
   * branch of that region it's the boundary of: each of its specks is the
   * end of a ray of that branch, drawn into the region from it.
   */
  readonly bounds?: { readonly region: number; readonly branch: number };
}

/**
 * How a ray ends: on its boundary on the screen, where a speck of the
 * boundary curve grows it, or at an edge of the screen with its boundary
 * beyond it (perhaps at ±∞, too large for a float), where no speck can be
 * seen and the ray twinkles on its own.
 */
export type RayEnd = "boundary" | "beyond";

/** One ray of a dense region, from `from` to `to` across its line. */
export interface ShimmerRay {
  readonly from: number;
  readonly to: number;
  /** How it ends at `from` and `to`; nothing where its branch stops. */
  readonly fromEnd?: RayEnd;
  readonly toEnd?: RayEnd;
}

/** A dense region on the canvas. */
export interface ShimmerRegion {
  readonly color: string;
  /** Whether its lines are columns of pixels (x) or rows (y). */
  readonly along: "x" | "y";
  /** How many lines there are. */
  readonly lines: number;
  /**
   * For each branch, the rays on each line where it holds: the solutions
   * a value along the region (an x, for along x) on that branch gives.
   */
  readonly rays: readonly (readonly (readonly ShimmerRay[] | undefined)[])[];
  /**
   * The share of solutions, from 0 to 1, on each stretch of each line, as
   * `[from, to, share]`, for the tint.
   */
  readonly shares: readonly (
    readonly (readonly [number, number, number])[] | undefined
  )[];
}

/**
 * A speck of a dense curve, which twinkles in and out at `speed` lives a
 * second, at a fresh place each life.
 */
interface Speck {
  readonly phase: number;
  readonly speed: number;
  readonly size: number;
}

/** A line with each of its points' distances along it. */
interface Measured extends ShimmerLine {
  readonly lengths: readonly number[];
}

/** How many pixels of a dense curve there are for each speck. */
const pixelsPerSpeck = 1.4;
/** How wide a dense curve's band is, in pixels. */
const bandWidth = 4.75;
/** How wide a ray is for each pixel of its speck's radius: ⅔ of its diameter. */
const rayWidth = 4 / 3;
/** How strong a ray's color is, beside its speck's. */
const rayAlpha = 0.13;
/** How faint a dense region's tint is where its share is 1. */
const tintAlpha = 0.12;

/** A number from 0 to 1 that looks random, the same for the same inputs. */
function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function measure(line: ShimmerLine): Measured {
  const lengths = [0];
  for (let i = 1; i < line.points.length; i++) {
    const [ax, ay] = line.points[i - 1]!;
    const [bx, by] = line.points[i]!;
    lengths.push(lengths[i - 1]! + Math.hypot(bx - ax, by - ay));
  }
  return { ...line, lengths };
}

/** The point `d` pixels along `line`, and the direction it runs there. */
function pointAlong(
  { points, lengths }: Measured,
  d: number,
): [number, number, number, number] {
  let lo = 0;
  let hi = lengths.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (lengths[mid]! <= d) lo = mid;
    else hi = mid;
  }
  const span = lengths[hi]! - lengths[lo]! || 1;
  const k = (d - lengths[lo]!) / span;
  const [ax, ay] = points[lo]!;
  const [bx, by] = points[hi] ?? points[lo]!;
  // With the direction the line runs there, as a unit vector.
  const length = Math.hypot(bx - ax, by - ay) || 1;
  return [
    ax + (bx - ax) * k,
    ay + (by - ay) * k,
    (bx - ax) / length,
    (by - ay) / length,
  ];
}

/** A canvas the size of `like`, drawn on in the same units. */
function offscreen(like: HTMLCanvasElement, ratio: number) {
  const canvas = document.createElement("canvas");
  canvas.width = like.width;
  canvas.height = like.height;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { canvas, ctx };
}

/**
 * Sizes `canvas`'s backing store for `width` by `height` pixels at `ratio`,
 * only when that changes (setting a size reallocates it, even the same
 * one), and gives its context drawing in pixels, cleared.
 */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  ratio: number,
): CanvasRenderingContext2D {
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return ctx;
}

type Offscreen = ReturnType<typeof offscreen>;

/**
 * The canvases each shimmering canvas draws through, kept from one view to
 * the next, as a pan or zoom starts the shimmer again many times a second.
 */
const layers = new WeakMap<
  HTMLCanvasElement,
  { curves: Offscreen; specks: Offscreen; mask: Offscreen; tint: Offscreen }
>();

/** The layers for `canvas`, made again only when its size changes. */
function layersFor(canvas: HTMLCanvasElement, ratio: number) {
  const kept = layers.get(canvas);
  if (
    kept &&
    kept.curves.canvas.width === canvas.width &&
    kept.curves.canvas.height === canvas.height
  ) {
    for (const { ctx } of Object.values(kept)) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    return kept;
  }
  const made = {
    curves: offscreen(canvas, ratio),
    specks: offscreen(canvas, ratio),
    mask: offscreen(canvas, ratio),
    tint: offscreen(canvas, ratio),
  };
  layers.set(canvas, made);
  return made;
}

/** Specks for `count` places, each with its own life. */
const specksFor = (key: number, count: number): Speck[] =>
  Array.from({ length: count }, (_, j) => ({
    phase: hash(key, j),
    speed: 0.4 + hash(j, key) * 0.9,
    size: 0.75 + hash(key + j, j) * 1.25,
  }));

/** How bright a speck is now, and which life it's in. */
function life(speck: Speck, seconds: number) {
  const age = seconds * speck.speed + speck.phase;
  const n = Math.floor(age);
  return { n, glow: Math.sin((age - n) * Math.PI) };
}

/**
 * Draws `lines` and `regions` shimmering on `canvas`, which is `width` by
 * `height` in its own pixels (its backing store is sized here, for the
 * screen's pixel ratio). It animates until the returned function is
 * called, and holds still for anyone who prefers reduced motion.
 */
export function shimmer(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  given: readonly ShimmerLine[],
  regions: readonly ShimmerRegion[] = [],
): () => void {
  const lines = given.filter((l) => l.points.length > 0).map(measure);
  const ratio = window.devicePixelRatio || 1;
  const ctx = fitCanvas(canvas, width, height, ratio);
  if (lines.length === 0 && regions.length === 0) return () => {};

  const { curves, specks, mask, tint } = layersFor(canvas, ratio);
  const lineSpecks = lines.map((line, i) =>
    specksFor(i, Math.ceil(line.lengths.at(-1)! / pixelsPerSpeck) + 1),
  );

  // Each region's tint, drawn once from its stretches: one path for each
  // share, so a few fills draw it all.
  for (const region of regions) {
    const byShare = new Map<number, Path2D>();
    region.shares.forEach((stretches, p) => {
      for (const [from, to, share] of stretches ?? []) {
        let path = byShare.get(share);
        if (!path) byShare.set(share, (path = new Path2D()));
        if (region.along === "x") path.rect(p, from, 1, to - from);
        else path.rect(from, p, to - from, 1);
      }
    });
    tint.ctx.fillStyle = region.color;
    for (const [share, path] of byShare) {
      tint.ctx.globalAlpha = tintAlpha * share;
      tint.ctx.fill(path);
    }
  }
  tint.ctx.globalAlpha = 1;
  const strokeBands = (c: CanvasRenderingContext2D, lineWidth: number) => {
    c.lineWidth = lineWidth;
    c.lineJoin = "round";
    for (const { points, color, open } of lines) {
      c.strokeStyle = color;
      c.lineCap = open ? "butt" : "round";
      c.setLineDash(open ? [8, 6] : []);
      c.beginPath();
      points.forEach(([x, y], i) =>
        i === 0 ? c.moveTo(x, y) : c.lineTo(x, y),
      );
      c.stroke();
    }
  };

  /**
   * The ray from a speck at (x, y) on a curve bounding a dense region: the
   * ray of its branch on the speck's line that ends on the boundary nearest
   * the speck, from the speck to its other end. A ray whose boundary is off
   * the screen twinkles on its own instead, as the speck can't be seen.
   */
  const rayFrom = (
    bounds: NonNullable<ShimmerLine["bounds"]>,
    x: number,
    y: number,
  ): [[number, number], [number, number]] | undefined => {
    const region = regions[bounds.region];
    if (!region) return undefined;
    const [p, q] = region.along === "x" ? [x, y] : [y, x];
    const found = region.rays[bounds.branch]?.[Math.floor(p)];
    let best: { far: number; distance: number } | undefined;
    for (const { from, to, fromEnd, toEnd } of found ?? []) {
      for (const [end, far, kind] of [
        [from, to, fromEnd],
        [to, from, toEnd],
      ] as const) {
        const distance = Math.abs(end - q);
        if (kind === "boundary" && (!best || distance < best.distance)) {
          best = { far, distance };
        }
      }
    }
    if (!best) return undefined;
    const end: [number, number] =
      region.along === "x" ? [x, best.far] : [best.far, y];
    return [[x, y], end];
  };

  /** Rays to draw, by color and width, so rays alike share a path. */
  type Rays = Map<string, { color: string; path: Path2D; thickness: number }>;

  /** Adds a ray from `a` to `b`, as wide as a speck of radius `r` makes it. */
  const addRay = (
    rays: Rays,
    color: string,
    r: number,
    a: readonly [number, number],
    b: readonly [number, number],
  ) => {
    const thickness = Math.round(r * rayWidth * 10) / 10;
    const key = `${color} ${thickness}`;
    let bucket = rays.get(key);
    if (!bucket) {
      bucket = { color, path: new Path2D(), thickness };
      rays.set(key, bucket);
    }
    bucket.path.moveTo(...a);
    bucket.path.lineTo(...b);
  };

  // Rays whose boundary is beyond the screen twinkle as its specks would:
  // as many to a line as there are specks to a pixel of a curve crossing
  // it, each as wide as its unseen speck.
  const beyondSpecks = regions.map((region, i) =>
    region.rays.map((_, b) =>
      specksFor(2000 + i * 10 + b, Math.ceil(region.lines / pixelsPerSpeck)),
    ),
  );

  /** The rays of each region whose boundaries are beyond the screen. */
  const drawBeyond = (seconds: number, rays: Rays) => {
    for (const [i, region] of regions.entries()) {
      for (const [b, branch] of region.rays.entries()) {
        for (const [j, speck] of beyondSpecks[i]![b]!.entries()) {
          const { n, glow } = life(speck, seconds);
          if (glow < 0.15) continue;
          const p = Math.floor(hash(j, n) * region.lines);
          const at = (q: number): [number, number] =>
            region.along === "x" ? [p + 0.5, q] : [q, p + 0.5];
          for (const { from, to, fromEnd, toEnd } of branch[p] ?? []) {
            if (fromEnd === "beyond") {
              addRay(rays, region.color, speck.size * glow, at(from), at(to));
            } else if (toEnd === "beyond") {
              addRay(rays, region.color, speck.size * glow, at(to), at(from));
            }
          }
        }
      }
    }
  };

  /**
   * The dense curves, tinted, on their own canvas, and the rays their
   * specks grow into the regions they bound, by how wide they are.
   */
  const drawCurves = (seconds: number, rays: Rays) => {
    const s = specks.ctx;
    s.clearRect(0, 0, width, height);
    const filled = new Path2D();
    for (const [i, line] of lines.entries()) {
      const total = line.lengths.at(-1)!;
      for (const [j, speck] of lineSpecks[i]!.entries()) {
        const { n, glow } = life(speck, seconds);
        if (glow < 0.15) continue;
        const [x, y, dx, dy] = pointAlong(line, hash(j, n) * total);
        const offset = (hash(n, j) - 0.5) * bandWidth;
        const r = speck.size * glow;
        filled.moveTo(x + r, y + offset);
        filled.arc(x, y + offset, r, 0, 2 * Math.PI);
        if (!line.bounds) continue;
        // Specks are even along the curve, but a region's rays should be
        // even across them, as its solutions are: so a speck grows a ray
        // with the chance of how squarely the curve crosses the rays there,
        // and where it runs along them, few do.
        const along = regions[line.bounds.region]?.along;
        const across = Math.abs(along === "y" ? dy : dx);
        if (hash(j + 0.5, n + 0.25) >= across) continue;
        const ray = rayFrom(line.bounds, x, y + offset);
        if (ray) addRay(rays, line.color, r, ...ray);
      }
    }
    s.fillStyle = "#000";
    s.fill(filled);

    // The band in one color, then only the specks inside it.
    const m = mask.ctx;
    m.globalCompositeOperation = "source-over";
    m.clearRect(0, 0, width, height);
    strokeBands(m, bandWidth);
    m.globalCompositeOperation = "destination-in";
    m.save();
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.drawImage(specks.canvas, 0, 0);
    m.restore();
    m.globalCompositeOperation = "source-over";

    const c = curves.ctx;
    c.clearRect(0, 0, width, height);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(mask.canvas, 0, 0);
    c.restore();
    // The specks, tinted with each curve's color.
    c.globalCompositeOperation = "source-atop";
    strokeBands(c, bandWidth + 2);
    // A very faint band behind them, so the curve's shape reads between specks.
    c.globalCompositeOperation = "destination-over";
    c.globalAlpha = 0.07;
    strokeBands(c, bandWidth);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  };

  const frame = (time: number) => {
    const seconds = time / 1000;
    ctx.clearRect(0, 0, width, height);
    if (regions.length > 0) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(tint.canvas, 0, 0);
      ctx.restore();
    }
    const rays: Rays = new Map();
    if (lines.length > 0) drawCurves(seconds, rays);
    drawBeyond(seconds, rays);
    // The rays under the curves, so each starts beneath its speck.
    ctx.lineCap = "butt";
    ctx.globalAlpha = rayAlpha;
    for (const { color, path, thickness } of rays.values()) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.stroke(path);
    }
    ctx.globalAlpha = 1;
    if (lines.length === 0) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(curves.canvas, 0, 0);
    ctx.restore();
  };

  // Draw at once, not on the next animation frame: a resize or pan starts
  // the shimmer again before that frame comes, which would leave it blank.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    frame(0);
    return () => {};
  }
  frame(performance.now());
  let request = requestAnimationFrame(function loop(time) {
    frame(time);
    request = requestAnimationFrame(loop);
  });
  return () => cancelAnimationFrame(request);
}
