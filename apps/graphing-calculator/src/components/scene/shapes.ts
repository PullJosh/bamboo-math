// What the graph is made of, as the numbers the GPU is given: lines, discs,
// flat rectangles and surfaces. Each is placed from an origin near it, worked
// out in doubles, since the GPU's floats are too coarse for a graph zoomed in
// far from 0.
import type { Vec3 } from "./camera";

/** Red, green, blue and opacity, each from 0 to 1. */
export type Color = readonly [number, number, number, number];

/** A color written `#rrggbb`, at `opacity`. */
export function colorOf(hex: string, opacity = 1): Color {
  const value = parseInt(hex.slice(1), 16);
  return [
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
    opacity,
  ];
}

/** A list of floats that grows, with no array made for each push. */
export class Floats {
  data = new Float32Array(256);
  length = 0;

  push(...values: number[]) {
    if (this.length + values.length > this.data.length) {
      const grown = new Float32Array(
        Math.max(this.data.length * 2, this.length + values.length),
      );
      grown.set(this.data.subarray(0, this.length));
      this.data = grown;
    }
    this.data.set(values, this.length);
    this.length += values.length;
  }
}

/** Floats for each line segment, disc, rectangle and vertex. */
export const lineFloats = 20;
export const discFloats = 13;
export const rectangleFloats = 8;
export const vertexFloats = 6;
export const surfaceFloats = 5;

export interface LineStyle {
  readonly color: Color;
  /** In pixels, as all sizes here are. */
  readonly width: number;
  /** The lengths of each dash and each gap. */
  readonly dash?: readonly [number, number];
}

export interface DiscStyle {
  readonly radius: number;
  readonly fill: Color;
  /** An outline centered on the disc's edge. */
  readonly stroke?: { readonly color: Color; readonly width: number };
}

/** A surface's triangles, as vertices (a place, then a normal) and indices. */
export interface Mesh {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
  readonly color: Color;
  /**
   * The axis this mesh gives the height along, 0 to 2, when the same surface
   * is also drawn along the others: it's shown only where it isn't steep.
   */
  readonly chart?: number;
  /** Whether lines are drawn across it at steps of z, as well as x and y. */
  readonly levels: boolean;
}

/** Shapes to draw together, each a point (x, y, z) from one origin. */
export class Shapes {
  readonly lines = new Floats();
  readonly discs = new Floats();
  readonly rectangles = new Floats();
  readonly meshes: Mesh[] = [];

  /** `scale` is the pixels per unit dashes are measured at. */
  constructor(
    readonly origin: Vec3 = [0, 0, 0],
    readonly scale = 1,
  ) {}

  /** A line through `points`, joined at each. */
  line(points: readonly Vec3[], style: LineStyle) {
    const { color, width, dash } = style;
    let along = 0;
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = [points[i]!, points[i + 1]!];
      const [before, after] = [points[i - 1] ?? a, points[i + 2] ?? b];
      this.lines.push(...before, ...a, ...b, ...after, ...color);
      this.lines.push(
        width,
        along,
        dash?.[0] ?? 0,
        dash ? dash[0] + dash[1] : 0,
      );
      along += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * this.scale;
    }
  }

  disc(center: Vec3, { radius, fill, stroke }: DiscStyle) {
    this.discs.push(...center, radius, ...fill);
    this.discs.push(...(stroke?.color ?? fill), stroke?.width ?? 0);
  }

  /** A rectangle in the xy-plane. */
  rectangle(x0: number, y0: number, x1: number, y1: number, color: Color) {
    this.rectangles.push(x0, y0, x1, y1, ...color);
  }
}

/** A point of a curve: where along it, and its value there. */
export type CurvePoint = readonly [t: number, v: number];

/** The parts of a line through `points` with values between `low` and `high`. */
export function clipLine(
  points: readonly CurvePoint[],
  low: number,
  high: number,
): CurvePoint[][] {
  const parts: CurvePoint[][] = [];
  let part: CurvePoint[] | undefined;
  for (let i = 0; i + 1 < points.length; i++) {
    const [[t0, v0], [t1, v1]] = [points[i]!, points[i + 1]!];
    // The parts of the way along this segment that it's inside for.
    let [from, to] = [0, 1];
    if (v0 !== v1) {
      const [atLow, atHigh] = [(low - v0) / (v1 - v0), (high - v0) / (v1 - v0)];
      from = Math.max(from, Math.min(atLow, atHigh));
      to = Math.min(to, Math.max(atLow, atHigh));
    } else if (v0 < low || v0 > high) to = -1;
    if (from >= to) {
      part = undefined;
      continue;
    }
    const at = (k: number): CurvePoint =>
      k === 0
        ? points[i]!
        : k === 1
          ? points[i + 1]!
          : [t0 + k * (t1 - t0), v0 + k * (v1 - v0)];
    if (!part || from > 0) parts.push((part = [at(from)]));
    part.push(at(to));
    if (to < 1) part = undefined;
  }
  return parts;
}

/**
 * The surface a line in the xy-plane sweeps out along z, from `-half` to
 * `half`.
 */
export function sheet(
  points: readonly (readonly [number, number])[],
  half: number,
  color: Color,
): Mesh {
  const vertices = new Float32Array(points.length * 2 * vertexFloats);
  const indices = new Uint32Array(Math.max(points.length - 1, 0) * 6);
  for (const [i, [x, y]] of points.entries()) {
    const before = points[i - 1] ?? points[i]!;
    const after = points[i + 1] ?? points[i]!;
    const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dx, dy) || 1;
    const normal = [-dy / length, dx / length, 0];
    vertices.set([x, y, -half, ...normal], 2 * i * vertexFloats);
    vertices.set([x, y, half, ...normal], (2 * i + 1) * vertexFloats);
    if (i + 1 < points.length) {
      const v = 2 * i;
      indices.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], 6 * i);
    }
  }
  return { vertices, indices, color, levels: true };
}

/** How near a line in the xy-plane, and so its sheet, comes to the middle. */
export function distanceTo(
  points: readonly (readonly [number, number])[],
): number {
  let nearest = Infinity;
  for (const [i, [x, y]] of points.entries()) {
    // The nearest place on the segment from the point before.
    const [fromX, fromY] = points[i - 1] ?? [x, y];
    const [dx, dy] = [x - fromX, y - fromY];
    const part = -(fromX * dx + fromY * dy) / (dx * dx + dy * dy || 1);
    const t = Math.min(Math.max(part, 0), 1);
    nearest = Math.min(nearest, Math.hypot(fromX + t * dx, fromY + t * dy));
  }
  return nearest;
}

/** How near the heights given to `heightField` come to the middle. */
export function distanceToField(
  heights: ArrayLike<number>,
  count: number,
  half: number,
): number {
  const step = (2 * half) / (count - 1);
  let nearest = Infinity;
  for (let k = 0; k < heights.length; k++) {
    const u = -half + Math.floor(k / count) * step;
    const v = -half + (k % count) * step;
    const distance = Math.hypot(u, v, heights[k]!);
    // Not so for NaN, where there's no surface.
    if (distance < nearest) nearest = distance;
  }
  return nearest;
}

/** The axes a surface's height along `axis` is a function of, in order. */
export const acrossAxes = (axis: number): [number, number] =>
  axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];

/**
 * A surface from its heights at a square grid of places, `count` each way,
 * from `-half` to `half`. `heights` lists the rows of the second axis for
 * each place on the first, with NaN where there's no surface. It has no
 * triangles there, nor where it goes from above the ball to below it between
 * one place and the next, which is more likely a break than a cliff.
 */
export function heightField(
  heights: ArrayLike<number>,
  count: number,
  half: number,
  axis: number,
  style: Pick<Mesh, "color" | "chart" | "levels">,
): Mesh {
  const [u, v] = acrossAxes(axis);
  const step = (2 * half) / (count - 1);
  const vertices = new Float32Array(count * count * vertexFloats);
  /** The slope at `i`, from its neighbors `by` away that have heights. */
  const slope = (i: number, by: number, first: boolean, last: boolean) => {
    const here = heights[i]!;
    const before = first ? NaN : heights[i - by]!;
    const after = last ? NaN : heights[i + by]!;
    const rise = (after - before) / (2 * step);
    if (Number.isFinite(rise)) return rise;
    if (Number.isFinite(after)) return (after - here) / step;
    return Number.isFinite(before) ? (here - before) / step : 0;
  };
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) {
      const at = i * count + j;
      const height = heights[at]!;
      if (!Number.isFinite(height)) continue;
      const du = slope(at, count, i === 0, i === count - 1);
      const dv = slope(at, 1, j === 0, j === count - 1);
      const length = Math.hypot(du, dv, 1);
      const o = at * vertexFloats;
      vertices[o + u] = -half + i * step;
      vertices[o + v] = -half + j * step;
      vertices[o + axis] = height;
      vertices[o + 3 + u] = -du / length;
      vertices[o + 3 + v] = -dv / length;
      vertices[o + 3 + axis] = 1 / length;
    }
  }
  const indices = new Uint32Array((count - 1) ** 2 * 6);
  let length = 0;
  const triangle = (a: number, b: number, c: number): boolean => {
    const [p, q, r] = [heights[a]!, heights[b]!, heights[c]!];
    if (!Number.isFinite(p + q + r)) return false;
    if (Math.max(p, q, r) > half && Math.min(p, q, r) < -half) return false;
    indices[length++] = a;
    indices[length++] = b;
    indices[length++] = c;
    return true;
  };
  for (let i = 0; i + 1 < count; i++) {
    for (let j = 0; j + 1 < count; j++) {
      const a = i * count + j;
      const [b, c, d] = [a + 1, a + count, a + count + 1];
      // Split the other way when a corner is missing, to keep what's left.
      if (Number.isFinite(heights[b]! + heights[c]!)) {
        triangle(a, b, c);
        triangle(c, b, d);
      } else {
        triangle(a, b, d);
        triangle(a, d, c);
      }
    }
  }
  return { vertices, indices: indices.slice(0, length), ...style };
}

/**
 * A square of heights in a landscape: `landscapeCells` cells each way, and one
 * more place all around it, so slopes at its edge are as the next square's.
 */
export interface Patch {
  /** Its heights, row by row along the first axis, from the mesh's origin. */
  readonly heights: ArrayLike<number>;
  /** How far apart its places are. */
  readonly step: number;
  /** Its first corner, not counting the places around it. */
  readonly corner: readonly [number, number];
}

export const landscapeCells = 128;
/** How many places a patch has each way. */
export const patchSide = landscapeCells + 3;

/**
 * A surface out to far away, from `patches` around the camera, each with cells
 * twice the size of the one before's, which it surrounds. Each is drawn only
 * where the one before isn't, and joined to it without a gap.
 */
export function landscape(
  patches: readonly Patch[],
  axis: number,
  style: Pick<Mesh, "color" | "chart" | "levels">,
): Mesh {
  const [u, v] = acrossAxes(axis);
  const size = patchSide ** 2;
  const vertices = new Float32Array(patches.length * size * vertexFloats);
  const indices = new Uint32Array(patches.length * landscapeCells ** 2 * 6);
  let length = 0;
  for (const [level, { heights: given, step, corner }] of patches.entries()) {
    const heights = Float64Array.from(given);
    // A place on the edge halfway along a larger cell's side is put on that
    // side, so there's no gap between the two.
    if (level + 1 < patches.length) {
      for (let k = 2; k < patchSide - 2; k += 2) {
        for (const [at, by] of [
          [patchSide + k, 1],
          [(patchSide - 2) * patchSide + k, 1],
          [k * patchSide + 1, patchSide],
          [k * patchSide + patchSide - 2, patchSide],
        ] as const) {
          heights[at] = (given[at - by]! + given[at + by]!) / 2;
        }
      }
    }
    const first = level * size;
    const slope = (at: number, by: number) => {
      const [before, here, after] = [
        given[at - by]!,
        given[at]!,
        given[at + by]!,
      ];
      const rise = (after - before) / (2 * step);
      if (Number.isFinite(rise)) return rise;
      if (Number.isFinite(after)) return (after - here) / step;
      return Number.isFinite(before) ? (here - before) / step : 0;
    };
    for (let i = 1; i < patchSide - 1; i++) {
      for (let j = 1; j < patchSide - 1; j++) {
        const at = i * patchSide + j;
        const height = heights[at]!;
        if (!Number.isFinite(height)) continue;
        const [du, dv] = [slope(at, patchSide), slope(at, 1)];
        const long = Math.hypot(du, dv, 1);
        const o = (first + at) * vertexFloats;
        vertices[o + u] = corner[0] + (i - 1) * step;
        vertices[o + v] = corner[1] + (j - 1) * step;
        vertices[o + axis] = height;
        vertices[o + 3 + u] = -du / long;
        vertices[o + 3 + v] = -dv / long;
        vertices[o + 3 + axis] = 1 / long;
      }
    }
    /**
     * Whether the surface breaks between a place and the next, as at a pole:
     * a steep step, larger than those on either side, which go the other way.
     */
    const breaks = (at: number, by: number) => {
      const rise = given[at + by]! - given[at]!;
      if (!(Math.abs(rise) > 4 * step)) return false;
      const before = given[at]! - given[at - by]!;
      const after = given[at + 2 * by]! - given[at + by]!;
      return (
        rise * before < 0 &&
        rise * after < 0 &&
        Math.abs(rise) > Math.max(Math.abs(before), Math.abs(after))
      );
    };
    const triangle = (a: number, b: number, c: number) => {
      if (!Number.isFinite(heights[a]! + heights[b]! + heights[c]!)) return;
      indices[length++] = first + a;
      indices[length++] = first + b;
      indices[length++] = first + c;
    };
    // The cells the patch before covers, which has half its size.
    const inner = patches[level - 1];
    const [holeI, holeJ] = inner
      ? inner.corner.map((c, k) => Math.round((c - corner[k]!) / step) + 1)
      : [];
    const inHole = (i: number, from: number | undefined) =>
      from !== undefined && i >= from && i < from + landscapeCells / 2;
    for (let i = 1; i <= landscapeCells; i++) {
      const across = inHole(i, holeI);
      for (let j = 1; j <= landscapeCells; j++) {
        if (across && inHole(j, holeJ)) continue;
        const a = i * patchSide + j;
        const [b, c, d] = [a + 1, a + patchSide, a + patchSide + 1];
        if (
          breaks(a, 1) ||
          breaks(c, 1) ||
          breaks(a, patchSide) ||
          breaks(b, patchSide)
        ) {
          continue;
        }
        if (Number.isFinite(heights[b]! + heights[c]!)) {
          triangle(a, b, c);
          triangle(c, b, d);
        } else {
          triangle(a, b, d);
          triangle(a, d, c);
        }
      }
    }
  }
  return { vertices, indices: indices.slice(0, length), ...style };
}
