// The shimmer that shows a curve a graph is dense with points on, as (−2)^x
// is on 2^x and −2^x: each curve's band is drawn as a mask, and specks
// twinkling along it are kept only inside the mask, so the curve reads as a
// line made of glittering dust, over a very faint band. Shared by every app
// that draws graphs, so dense curves look the same in each.

/** A dense curve on the canvas, as a polyline in its pixels. */
export interface ShimmerLine {
  readonly points: readonly (readonly [number, number])[];
  readonly color: string;
}

/**
 * A speck of a dense curve, which twinkles in and out at `speed` lives a
 * second, at a fresh place along its line each life.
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

/** The point `d` pixels along `line`. */
function pointAlong(
  { points, lengths }: Measured,
  d: number,
): [number, number] {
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
  return [ax + (bx - ax) * k, ay + (by - ay) * k];
}

/**
 * Draws `lines` shimmering on `canvas`, which is `width` by `height` in its
 * own pixels (its backing store is sized here, for the screen's pixel
 * ratio). It animates until the returned function is called, and holds
 * still for anyone who prefers reduced motion.
 */
export function shimmer(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  given: readonly ShimmerLine[],
): () => void {
  const lines = given.filter((l) => l.points.length > 0).map(measure);
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (lines.length === 0) return () => {};

  const mask = document.createElement("canvas");
  mask.width = canvas.width;
  mask.height = canvas.height;
  const mctx = mask.getContext("2d")!;

  const specks = lines.map((line, i) =>
    Array.from(
      { length: Math.ceil(line.lengths.at(-1)! / pixelsPerSpeck) + 1 },
      (_, j): Speck => ({
        phase: hash(i, j),
        speed: 0.4 + hash(j, i) * 0.9,
        size: 0.75 + hash(i + j, j) * 1.25,
      }),
    ),
  );

  const strokeBands = (c: CanvasRenderingContext2D, lineWidth: number) => {
    c.lineWidth = lineWidth;
    c.lineCap = "round";
    c.lineJoin = "round";
    for (const { points, color } of lines) {
      c.strokeStyle = color;
      c.beginPath();
      points.forEach(([x, y], i) =>
        i === 0 ? c.moveTo(x, y) : c.lineTo(x, y),
      );
      c.stroke();
    }
  };

  const frame = (time: number) => {
    const seconds = time / 1000;
    mctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    mctx.globalCompositeOperation = "source-over";
    mctx.clearRect(0, 0, width, height);
    strokeBands(mctx, bandWidth);
    // The band in one color, then only the specks inside it.
    mctx.globalCompositeOperation = "source-in";
    mctx.fillStyle = "#000";
    mctx.fillRect(0, 0, width, height);
    mctx.save();
    mctx.globalCompositeOperation = "destination-in";
    // A speck's life: it fades in at a fresh place, glows, and fades out.
    mctx.beginPath();
    for (const [i, line] of lines.entries()) {
      const total = line.lengths.at(-1)!;
      for (const [j, speck] of specks[i]!.entries()) {
        const age = seconds * speck.speed + speck.phase;
        const life = Math.floor(age);
        const glow = Math.sin((age - life) * Math.PI);
        if (glow < 0.15) continue;
        const [x, y] = pointAlong(line, hash(j, life) * total);
        const offset = (hash(life, j) - 0.5) * bandWidth;
        const r = speck.size * glow;
        mctx.moveTo(x + r, y + offset);
        mctx.arc(x, y + offset, r, 0, 2 * Math.PI);
      }
    }
    mctx.fill();
    mctx.restore();

    ctx.clearRect(0, 0, width, height);
    // The specks, tinted with each curve's color.
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(mask, 0, 0);
    ctx.restore();
    ctx.globalCompositeOperation = "source-atop";
    strokeBands(ctx, bandWidth + 2);
    // A very faint band behind them, so the curve's shape reads between specks.
    ctx.globalCompositeOperation = "destination-over";
    ctx.globalAlpha = 0.07;
    strokeBands(ctx, bandWidth);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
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
