// What the graph is made of, as the numbers the GPU is given: lines, discs,
// flat triangles and surfaces. Each is placed from an origin near it, worked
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

/** Floats for each line segment, disc, flat triangle, waved one and vertex. */
export const lineFloats = 21;
export const discFloats = 13;
export const triangleFloats = 10;
export const waveFloats = 17;
/** Its place, its normal, and the exponent there, if it's only dense. */
export const vertexFloats = 7;
export const surfaceFloats = 13;

export interface LineStyle {
  readonly color: Color;
  /** In pixels, as all sizes here are. */
  readonly width: number;
  /** The lengths of each dash and each gap. */
  readonly dash?: readonly [number, number];
  /** When it glows, for one that twinkles: any number, the same for as one. */
  readonly twinkle?: number;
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

/**
 * What part of the outside of a solid triangles are: a side that isn't part of
 * the solid itself (`open`, as for `z > xy`), one that is (`closed`), or where
 * it was cut off (`end`), which isn't shown.
 */
export type SolidPart = "end" | "open" | "closed";

/**
 * A solid, filled with its color, as triangles that together enclose it with
 * no gaps, each counterclockwise from outside.
 */
export interface Solid {
  readonly vertices: Float32Array;
  readonly parts: readonly {
    readonly part: SolidPart;
    readonly indices: Uint32Array;
  }[];
  readonly color: Color;
  /**
   * How much of it there is, from 0 to 1 for one that isn't whole, and over 1
   * for one that hides more than others.
   */
  readonly share?: number;
}

/**
 * A surface that everything shows through: a branch of one that's only dense, or
 * with no `numerator`, a sheet of a solid, which shows only nearly edge-on.
 */
export interface Veil extends Omit<Mesh, "chart"> {
  readonly twinkle?: number;
  /**
   * For one that's only dense, whether it has points where the exponent has an
   * even numerator or an odd one. The curves with some of those are drawn.
   */
  readonly numerator?: "even" | "odd";
  /**
   * The axis this gives the value along, and all that others give the same
   * along, for each place to be drawn by the one it faces the most.
   */
  readonly charts?: { readonly own: number; readonly all: readonly number[] };
  /** Whether it's dashed, as a side that isn't part of a solid is. */
  readonly open?: boolean;
}

/** Shapes to draw together, each a point (x, y, z) from one origin. */
export class Shapes {
  readonly lines = new Floats();
  readonly discs = new Floats();
  readonly triangles = new Floats();
  readonly waves = new Floats();
  readonly meshes: Mesh[] = [];
  readonly solids: Solid[] = [];
  readonly veils: Veil[] = [];

  /** `scale` is the pixels per unit dashes are measured at. */
  constructor(
    readonly origin: Vec3 = [0, 0, 0],
    readonly scale = 1,
  ) {}

  /** A line through `points`, joined at each. */
  line(points: readonly Vec3[], style: LineStyle) {
    const { color, width, dash, twinkle } = style;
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
        twinkle ?? -1,
      );
      along += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * this.scale;
    }
  }

  disc(center: Vec3, { radius, fill, stroke }: DiscStyle) {
    this.discs.push(...center, radius, ...fill);
    this.discs.push(...(stroke?.color ?? fill), stroke?.width ?? 0);
  }

  /** A triangle in the xy-plane. */
  triangle(a: CurvePoint, b: CurvePoint, c: CurvePoint, color: Color) {
    this.triangles.push(...a, ...b, ...c, ...color);
  }

  /**
   * A triangle in the xy-plane that's covered by waves, but for the gaps
   * between their lines. `phases` has how many waves it is to each corner,
   * `shares` how much of a wave is on one side of its line there, and `cover`
   * is how much of a wave its line is wide.
   */
  wave(
    corners: readonly [CurvePoint, CurvePoint, CurvePoint],
    phases: Vec3,
    shares: Vec3,
    color: Color,
    cover: number,
  ) {
    this.waves.push(...corners[0], ...corners[1], ...corners[2]);
    this.waves.push(...phases, ...shares, ...color, cover);
  }
}

/** A point of a curve: where along it, and its value there. */
export type CurvePoint = readonly [t: number, v: number];

/** How far through a wave each of its points is, closest where it turns. */
const wavePhases = [0, 0.02, 0.05, 0.1, 0.175, 0.25, 0.325, 0.4, 0.45, 0.48];

/**
 * A wave that goes between the two ends of a band, `long` from one crest to the
 * next. Its crests are at multiples of that, wherever the band starts.
 */
export function waveIn(
  band: readonly (readonly [low: CurvePoint, high: CurvePoint])[],
  long: number,
): CurvePoint[] {
  const points: CurvePoint[] = [];
  const [from, to] = [band[0]![0][0], band.at(-1)![0][0]];
  let i = 1;
  for (let half = Math.floor((2 * from) / long); half * long < 2 * to; half++) {
    for (const phase of wavePhases) {
      const t = (half / 2 + phase) * long;
      if (t < from || t > to) continue;
      while (i < band.length - 1 && band[i]![0][0] < t) i++;
      const [[[t0, low0], [, high0]], [[t1, low1], [, high1]]] = [
        band[i - 1]!,
        band[i]!,
      ];
      const part = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
      const low = low0 + part * (low1 - low0);
      const high = high0 + part * (high1 - high0);
      const up = 0.5 + 0.5 * Math.cos(2 * Math.PI * (half / 2 + phase));
      points.push([t, low + up * (high - low)]);
    }
  }
  return points;
}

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
 * Where a surface vanishes from: `[0, 0, 0, 1]` for a plane, which does from
 * everywhere on it, and `[x, y, z, 2]` for a sheet that's straight only along
 * that direction, which does from there. Any other is seen from everywhere, and
 * is all zeros.
 */
export function vanishing(vertices: ArrayLike<number>): number[] {
  const normals: Vec3[] = [];
  for (let o = 0; o < vertices.length; o += vertexFloats) {
    const normal = [3, 4, 5].map((k) => vertices[o + k]!) as unknown as Vec3;
    if (Math.hypot(...normal) > 0.5) normals.push(normal);
  }
  const [first] = normals;
  if (!first) return [0, 0, 0, 0];
  // The direction across two of its normals, from the two furthest apart.
  let across: Vec3 = [0, 0, 0];
  let most = 0;
  for (const normal of normals) {
    const product = cross(first, normal);
    const length = Math.hypot(...product);
    if (length > most) [across, most] = [product, length];
  }
  if (most < 1e-3) return [0, 0, 0, 1];
  const along = across.map((value) => value / most);
  const straight = normals.every(
    (normal) =>
      Math.abs(normal.reduce((sum, value, k) => sum + value * along[k]!, 0)) <
      1e-3,
  );
  return straight ? [...along, 2] : [0, 0, 0, 0];
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** How many rows of triangles a sheet has. */
export const sheetRows = 16;

/**
 * The surface a line in the xy-plane sweeps out along z, from `-half` to
 * `half`. It has a few rows of triangles, for the shader to bend.
 */
export function sheet(
  points: readonly (readonly [number, number])[],
  half: number,
  color: Color,
): Mesh {
  const across = sheetRows + 1;
  const vertices = new Float32Array(points.length * across * vertexFloats);
  const cells = Math.max(points.length - 1, 0) * sheetRows;
  const indices = new Uint32Array(cells * 6);
  let filled = 0;
  for (const [i, [x, y]] of points.entries()) {
    const before = points[i - 1] ?? points[i]!;
    const after = points[i + 1] ?? points[i]!;
    const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dx, dy) || 1;
    const normal = [-dy / length, dx / length, 0];
    for (let row = 0; row < across; row++) {
      const v = i * across + row;
      const z = half * ((2 * row) / sheetRows - 1);
      vertices.set([x, y, z, ...normal], v * vertexFloats);
      if (i + 1 === points.length || row === sheetRows) continue;
      const next = v + across;
      indices.set([v, v + 1, next, next, v + 1, next + 1], filled);
      filled += 6;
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
  exponents?: ArrayLike<number>,
): Mesh {
  const order = [...acrossAxes(axis), axis];
  const vertices = new Float32Array((positions.length / 3) * vertexFloats);
  for (let i = 0; i < positions.length; i += 3) {
    const o = (i / 3) * vertexFloats;
    for (const [k, to] of order.entries()) {
      vertices[o + to] = positions[i + k]! - origin[to]!;
      vertices[o + 3 + to] = normals[i + k]!;
    }
    vertices[o + 6] = exponents?.[i / 3] ?? 0;
  }
  return { vertices, indices: triangles, ...style };
}

/** A line of `points`, three numbers each as a surface's are, from `origin`. */
export function placedLine(
  points: ArrayLike<number>,
  origin: Vec3,
  axis: number,
): Vec3[] {
  const order = [...acrossAxes(axis), axis];
  return Array.from({ length: points.length / 3 }, (_, i) => {
    const place: [number, number, number] = [0, 0, 0];
    for (const [k, to] of order.entries()) {
      place[to] = points[3 * i + k]! - origin[to]!;
    }
    return place;
  });
}

/** A solid as sampled, in graph coordinates. */
export interface SampledSolid {
  readonly positions: ArrayLike<number>;
  readonly normals: ArrayLike<number>;
  readonly sides: readonly {
    readonly triangles: Uint32Array;
    readonly included: boolean;
  }[];
  readonly ends: Uint32Array;
  /** Surfaces of it with nothing between them, or left out of it. */
  readonly sheets?: SampledSolid["sides"];
}

/** A sampled solid, placed from `origin`. */
export function placedSolid(
  { positions, normals, sides, ends, sheets }: SampledSolid,
  origin: Vec3,
  color: Color,
  share?: number,
): Solid {
  const vertices = new Float32Array((positions.length / 3) * vertexFloats);
  for (let i = 0; i < positions.length; i += 3) {
    const o = (i / 3) * vertexFloats;
    for (let axis = 0; axis < 3; axis++) {
      vertices[o + axis] = positions[i + axis]! - origin[axis]!;
      vertices[o + 3 + axis] = normals[i + axis]!;
    }
  }
  return {
    vertices,
    parts: [
      { part: "end", indices: ends },
      // One that isn't whole has no sides of its own.
      ...sides.map(({ triangles, included }) => ({
        part:
          share !== undefined
            ? ("end" as const)
            : included
              ? ("closed" as const)
              : ("open" as const),
        indices: triangles,
      })),
      // What's left out of it as a surface is a side facing both ways, which
      // encloses nothing.
      ...(share === undefined ? (sheets ?? []) : [])
        .filter(({ included }) => !included)
        .map(({ triangles }) => ({
          part: "open" as const,
          indices: Uint32Array.from([
            ...triangles,
            ...Uint32Array.from(triangles).reverse(),
          ]),
        })),
    ],
    color,
    share,
  };
}

/**
 * The space inside a closed mesh, which a surface goes all through. There's more
 * of it than of a solid, since it's as good as opaque.
 */
export function tintOf({ vertices, indices, color }: Mesh): Solid {
  return { vertices, parts: [{ part: "end", indices }], color, share: 6 };
}

/** Whether a closed mesh goes all around the middle. */
export function isAround({ vertices, indices }: Mesh): boolean {
  // The times a ray straight up from just beside the middle goes through it.
  const [x, y] = [1.7e-4, 2.3e-4];
  let isIn = false;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => {
      const o = indices[i + k]! * vertexFloats;
      return [vertices[o]! - x, vertices[o + 1]! - y, vertices[o + 2]!];
    }) as [number[], number[], number[]];
    const across = (p: number[], q: number[]) => p[0]! * q[1]! - p[1]! * q[0]!;
    const [ofC, ofA, ofB] = [across(a, b), across(b, c), across(c, a)];
    const all = ofA + ofB + ofC;
    if (all === 0 || Math.min(ofA / all, ofB / all, ofC / all) < 0) continue;
    if ((ofA * a[2]! + ofB * b[2]! + ofC * c[2]!) / all > 0) isIn = !isIn;
  }
  return isIn;
}

/** How near a mesh's vertices come to the middle. */
export function distanceToMesh({ vertices }: Pick<Mesh, "vertices">): number {
  let nearest = Infinity;
  for (let o = 0; o < vertices.length; o += vertexFloats) {
    nearest = Math.min(
      nearest,
      Math.hypot(vertices[o]!, vertices[o + 1]!, vertices[o + 2]!),
    );
  }
  return nearest;
}
