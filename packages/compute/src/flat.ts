import type { Relation } from "@bamboo-math/structs";
import {
  clipped,
  isNought,
  settledOn,
  zerosAlong,
  distance,
  type Place,
} from "./along.js";
import { differenceField, type Field } from "./bounds.js";
import { compileFloatOf } from "./float.js";
import { compileHolds } from "./holds.js";
import type { Links } from "./links.js";
import { loneZeros } from "./lone.js";
import type { Scope } from "./scope.js";
import { offCenter, traceSurface } from "./traceSurface.js";
import { findWaves } from "./waves.js";

// The part of a graph in space with no volume, for a condition with an
// equation in it: the surface of one, the lines where two meet, or the points
// where three do, cut down to where all else holds.

/** What a condition with an equation in it gives, from {@link compileFlat}. */
export interface Flat {
  readonly positions: number[];
  readonly normals: number[];
  readonly triangles: number[];
  readonly lines: (readonly Place[])[];
  readonly points: Place[];
}

type Lines = readonly [readonly number[], readonly number[], readonly number[]];

/** The values of `field` at every point of a grid. */
export function valuesOn(field: Field, [xs, ys, zs]: Lines): Float64Array {
  const values = new Float64Array(xs.length * ys.length * zs.length);
  const at = [0, 0, 0];
  let g = 0;
  for (const x of xs) {
    at[0] = x;
    for (const y of ys) {
      at[1] = y;
      for (const z of zs) {
        at[2] = z;
        values[g++] = field(at);
      }
    }
  }
  return values;
}

/** Whether a function is 0 at a place, or as near as finding it comes. */
const isNear = (field: Field, at: Place) =>
  Math.abs(field(at)) <= 1e-7 * Math.max(1, ...at.map(Math.abs));

/**
 * Prepares what `links`, with at least one equation, have to give, and returns
 * a function that samples it on a grid. `instead` is what to trace in place of
 * the first equation's difference.
 */
export function compileFlat(
  { equations, exclusions, inequalities }: Links,
  scope: Scope,
  variables: readonly string[],
  instead?: Field,
): (grid: Lines) => Flat {
  const compile = (link: Relation) =>
    differenceField(link, (node) => compileFloatOf(node, scope, variables));
  const [first, ...rest] = equations.map(compile);
  const lefts = exclusions.map(compile);
  const tests = inequalities.map((link) =>
    compileHolds(link, scope, variables),
  );
  const isIn = (at: Place) => tests.every((test) => test(...at) === true);
  const isLeftOut = (at: Place) => lefts.some((field) => isNear(field, at));
  return (grid) => {
    const lines = grid.map(offCenter) as unknown as Lines;
    const traces = instead ?? first!;
    const values = valuesOn(traces, lines);
    // Where its waves are too close together to follow, it isn't traced.
    const waves = findWaves(traces, lines, values, true);
    const traced = traceSurface(traces, lines, values, waves?.cells);
    let mesh: Mesh | undefined = {
      positions: [...traced.positions],
      normals: [...traced.normals],
      triangles: [...traced.triangles],
    };
    const lone =
      waves || instead
        ? { points: [], lines: [] }
        : loneZeros(first!, lines, values, traced.positions);
    let found: Place[][] = lone.lines.map((line) => [...line]);
    let points: Place[] = [...lone.points];
    for (const [i, field] of rest.entries()) {
      const others = [first!, ...rest.slice(0, i)];
      const along = found.map((line) => zerosAlong(line, field, others));
      points = [
        ...points.filter((at) => isNear(field, at)),
        ...along.flatMap((each) => each.points),
      ];
      found = along.flatMap((each) => each.lines);
      if (!mesh) continue;
      // Two that are the same surface meet all over it.
      const same: boolean = placesOf(mesh).every((at) =>
        isNought(field(at), at),
      );
      if (same) continue;
      found.push(...contour(mesh, field, others));
      mesh = undefined;
    }
    const kept = found
      .flatMap((line) => clipped(line, isIn))
      .filter((line) => !line.every(isLeftOut));
    const shown = mesh && clippedMesh(mesh, isIn);
    const isGone = shown && placesOf(shown).every(isLeftOut);
    return {
      ...(shown && !isGone
        ? shown
        : { positions: [], normals: [], triangles: [] }),
      lines: kept,
      points: points
        .filter((at) => isIn(at) && !isLeftOut(at))
        .filter(
          (p, i, all) =>
            all.findIndex(
              (q) => distance(p, q) <= 1e-7 * Math.max(1, ...p.map(Math.abs)),
            ) === i,
        ),
    };
  };
}

interface Mesh {
  readonly positions: number[];
  readonly normals: number[];
  readonly triangles: number[];
}

const placeOf = ({ positions }: Mesh, p: number): Place =>
  positions.slice(3 * p, 3 * p + 3);

const placesOf = (mesh: Mesh): Place[] =>
  Array.from({ length: mesh.positions.length / 3 }, (_, p) => placeOf(mesh, p));

/** The part of a mesh where `keeps` is true. */
function clippedMesh(mesh: Mesh, keeps: (at: Place) => boolean): Mesh {
  const held = placesOf(mesh).map(keeps);
  if (held.every(Boolean)) return mesh;
  const positions = [...mesh.positions];
  const normals = [...mesh.normals];
  const triangles: number[] = [];
  const cuts = new Map<string, number>();
  /** The vertex where it stops, from `p`, where it's kept, to `q`. */
  const cut = (p: number, q: number) => {
    const key = `${p} ${q}`;
    const known = cuts.get(key);
    if (known !== undefined) return known;
    const [from, to] = [placeOf(mesh, p), placeOf(mesh, q)];
    const at = (t: number) => from.map((v, axis) => v + t * (to[axis]! - v));
    let [inside, outside] = [0, 1];
    for (let i = 0; i < 24; i++) {
      const middle = (inside + outside) / 2;
      if (keeps(at(middle))) inside = middle;
      else outside = middle;
    }
    const added = positions.push(...at(inside)) / 3 - 1;
    const normal = [0, 1, 2].map((axis) => {
      const [a, b] = [mesh.normals[3 * p + axis]!, mesh.normals[3 * q + axis]!];
      return a + inside * (b - a);
    });
    const size = Math.hypot(...normal) || 1;
    normals.push(...normal.map((t) => t / size));
    cuts.set(key, added);
    return added;
  };
  for (let i = 0; i < mesh.triangles.length; i += 3) {
    const corners = mesh.triangles.slice(i, i + 3);
    const kept = corners.map((p) => held[p]!);
    const count = kept.filter(Boolean).length;
    if (count === 0) continue;
    if (count === 3) {
      triangles.push(...corners);
      continue;
    }
    const alone = kept.indexOf(count === 1);
    const [p, q, r] = [0, 1, 2].map((k) => corners[(alone + k) % 3]!) as [
      number,
      number,
      number,
    ];
    if (count === 1) triangles.push(p, cut(p, q), cut(p, r));
    else {
      const [fromQ, fromR] = [cut(q, p), cut(r, p)];
      triangles.push(fromQ, q, r, fromQ, r, fromR);
    }
  }
  return { positions, normals, triangles };
}

/** The lines on a mesh, where `others` are 0, that `field` is 0 along. */
function contour(
  mesh: Mesh,
  field: Field,
  others: readonly Field[],
): Place[][] {
  const places = placesOf(mesh);
  // Vertices at one place with different normals are one point.
  const names = places.map((at) => at.map((t) => t.toPrecision(11)).join());
  const values = places.map(field);
  const fields = [...others, field];
  const known = new Map<string, Place>();
  const crossing = (p: number, q: number): string | undefined => {
    const [from, to] = names[p]! < names[q]! ? [p, q] : [q, p];
    const key = `${names[from]!} ${names[to]!}`;
    if (known.has(key)) return key;
    const [a, b] = [places[from]!, places[to]!];
    let [low, high] = [0, 1];
    const at = (t: number) => a.map((v, axis) => v + t * (b[axis]! - v));
    const isOver = values[from]! > 0;
    for (let i = 0; i < 40; i++) {
      const middle = (low + high) / 2;
      if (field(at(middle)) > 0 === isOver) low = middle;
      else high = middle;
    }
    // At a pole it jumps past 0.
    const most = Math.max(Math.abs(values[from]!), Math.abs(values[to]!));
    if (!(Math.abs(field(at(low))) <= 1e-2 * most)) return undefined;
    known.set(key, settledOn(at(low), fields, distance(a, b)));
    return key;
  };
  const next = new Map<string, string[]>();
  const link = (p: string, q: string) => {
    if (p === q) return;
    for (const [from, to] of [
      [p, q],
      [q, p],
    ] as const) {
      const ends = next.get(from) ?? [];
      if (!ends.includes(to)) next.set(from, [...ends, to]);
    }
  };
  for (let i = 0; i < mesh.triangles.length; i += 3) {
    const corners = mesh.triangles.slice(i, i + 3);
    if (corners.some((p) => Number.isNaN(values[p]!))) continue;
    const ends = [0, 1, 2]
      .map((k) => [corners[k]!, corners[(k + 1) % 3]!] as const)
      .filter(([p, q]) => values[p]! > 0 !== values[q]! > 0)
      .map(([p, q]) => crossing(p, q));
    if (ends.length === 2 && ends[0] && ends[1]) link(ends[0], ends[1]);
  }
  const lines: Place[][] = [];
  const follow = (start: string) => {
    const line = [known.get(start)!];
    for (let at = start; ;) {
      const to = next.get(at)?.[0];
      if (to === undefined) break;
      next.set(
        at,
        next.get(at)!.filter((each) => each !== to),
      );
      next.set(
        to,
        next.get(to)!.filter((each) => each !== at),
      );
      line.push(known.get(to)!);
      at = to;
    }
    if (line.length > 1) lines.push(line);
  };
  for (const [name, ends] of [...next]) if (ends.length !== 2) follow(name);
  for (const name of [...next.keys()]) follow(name);
  return lines;
}
