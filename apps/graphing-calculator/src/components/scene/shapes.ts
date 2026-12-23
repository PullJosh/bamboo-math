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

/** The axes a surface's height along `axis` is a function of, in order. */
export const acrossAxes = (axis: number): [number, number] =>
  axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];

/** A surface as sampled: its vertices in graph coordinates, and triangles. */
export interface SampledSurface {
  /** Each vertex's place on the two axes across from its height, then that. */
  readonly positions: ArrayLike<number>;
  /** Each vertex's unit normal, in the same order. */
  readonly normals: ArrayLike<number>;
  readonly triangles: Uint32Array;
}

/** A sampled surface with its heights along `axis`, placed from `origin`. */
export function surfaceMesh(
  { positions, normals, triangles }: SampledSurface,
  origin: Vec3,
  axis: number,
  style: Pick<Mesh, "color" | "chart" | "levels">,
): Mesh {
  const order = [...acrossAxes(axis), axis];
  const vertices = new Float32Array((positions.length / 3) * vertexFloats);
  for (let i = 0; i < positions.length; i += 3) {
    const o = (i / 3) * vertexFloats;
    for (const [k, to] of order.entries()) {
      vertices[o + to] = positions[i + k]! - origin[to]!;
      vertices[o + 3 + to] = normals[i + k]!;
    }
  }
  return { vertices, indices: triangles, ...style };
}

/** How near a mesh's vertices come to the middle. */
export function distanceToMesh({ vertices }: Mesh): number {
  let nearest = Infinity;
  for (let o = 0; o < vertices.length; o += vertexFloats) {
    nearest = Math.min(
      nearest,
      Math.hypot(vertices[o]!, vertices[o + 1]!, vertices[o + 2]!),
    );
  }
  return nearest;
}
