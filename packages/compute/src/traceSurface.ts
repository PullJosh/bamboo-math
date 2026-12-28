import type { Field } from "./bounds.js";
import {
  boxTetrahedra,
  dot,
  edgeKey,
  faceNormal,
  prismTetrahedra,
  unit,
  type Four,
  type Three,
} from "./tetrahedra.js";
import { zeroOf } from "./trace.js";

// Tracing where a function of three variables is 0, for an equation that can't
// be solved for any of them, as `trace.ts` does for two. Space is cut into
// tetrahedra, and the surface crosses one between the places it crosses its
// edges: where the function changes sign, or where it only comes down to 0
// and goes back up, as `sin(xyz) − 1` does.

/** The surface where a function is 0, from {@link traceSurface}. */
export interface TracedSurface {
  /** Three numbers for each vertex. */
  readonly positions: Float64Array;
  /** Three numbers for each vertex: the unit vector across the surface. */
  readonly normals: Float32Array;
  /** Three vertices each, counterclockwise seen from where its normals point. */
  readonly triangles: Uint32Array;
}

/** The ways to split a tetrahedron's corners in two, by a surface through it. */
const splits: readonly (readonly [readonly number[], readonly number[]])[] = [
  [[0], [1, 2, 3]],
  [[1], [0, 2, 3]],
  [[2], [0, 1, 3]],
  [[3], [0, 1, 2]],
  [
    [0, 1],
    [2, 3],
  ],
  [
    [0, 2],
    [1, 3],
  ],
  [
    [0, 3],
    [1, 2],
  ],
];

/**
 * `lines` with all but its ends moved over by part of a step. What's graphed
 * is often symmetric, with its creases and edges right on multiples of a step,
 * where which side a sample is on is only a matter of rounding.
 */
export const offCenter = (lines: readonly number[]) =>
  lines.map((t, i) =>
    i === 0 || i + 1 === lines.length ? t : t + 0.137 * (lines[i + 1]! - t),
  );

/** How many places along an edge are tried for one near a touch. */
const tries = 6;

/**
 * Traces the surface where `field` is 0, on the grid at `lines`, which are best
 * {@link offCenter}. `leftOut` has the cells to leave out, by the numbers of
 * their first grid points.
 */
export function traceSurface(
  field: Field,
  lines: readonly [readonly number[], readonly number[], readonly number[]],
  values: Float64Array,
  leftOut?: Uint8Array,
): TracedSurface {
  const [xs, ys, zs] = lines;
  const [nx, ny, nz] = [xs.length, ys.length, zs.length];
  const count = nx * ny * nz;
  const cell = Math.min(
    ...[xs, ys, zs].map((line) =>
      line.reduce(
        (least, t, i) => (i > 0 ? Math.min(least, t - line[i - 1]!) : least),
        Infinity,
      ),
    ),
  );

  const place = [0, 0, 0];
  const valueAt = (x: number, y: number, z: number) => {
    place[0] = x;
    place[1] = y;
    place[2] = z;
    return field(place);
  };

  // Points are numbered: the grid's, and then those found between them.
  const added: number[] = [];
  const addedValues: number[] = [];
  const placeOf = (p: number): Three =>
    p < count
      ? [
          xs[Math.floor(p / (ny * nz))]!,
          ys[Math.floor(p / nz) % ny]!,
          zs[p % nz]!,
        ]
      : [
          added[3 * (p - count)]!,
          added[3 * (p - count) + 1]!,
          added[3 * (p - count) + 2]!,
        ];
  const valueOf = (p: number) =>
    p < count ? values[p]! : addedValues[p - count]!;
  const add = (at: Three, value: number) => {
    added.push(...at);
    return count + addedValues.push(value) - 1;
  };
  /** The places from `p` (at 0) to `q` (at 1), and the values there. */
  const between = (p: number, q: number) => {
    const [from, to] = [placeOf(p), placeOf(q)];
    const at = (t: number): Three => [
      from[0] + t * (to[0] - from[0]),
      from[1] + t * (to[1] - from[1]),
      from[2] + t * (to[2] - from[2]),
    ];
    return { at, value: (t: number) => valueAt(...at(t)) };
  };

  /** The last place with a value from `p`, which has one, to `q`, with none. */
  const ends = new Map<number, number>();
  const endOf = (p: number, q: number): number => {
    const key = edgeKey(p, q);
    const known = ends.get(key);
    if (known !== undefined) return known;
    const { at, value } = between(p, q);
    let [last, none] = [0, 1];
    for (let i = 0; i < 40; i++) {
      const t = (last + none) / 2;
      if (Number.isFinite(value(t))) last = t;
      else none = t;
    }
    const end = add(at(last), last === 0 ? valueOf(p) : value(last));
    ends.set(key, end);
    return end;
  };

  /**
   * Where the surface crosses between two points on either side of it, or −1
   * for only a jump or a pole.
   */
  const crossings = new Map<number, number>();
  const crossingOf = (p: number, q: number): number => {
    const key = edgeKey(p, q);
    const known = crossings.get(key);
    if (known !== undefined) return known;
    const [from, to] = valueOf(p) > 0 ? [p, q] : [q, p];
    const { at, value } = between(from, to);
    const t =
      valueOf(to) === 0
        ? 1
        : zeroOf((k) =>
            k === 0 ? valueOf(from) : k === 1 ? valueOf(to) : value(k),
          );
    const found = t === undefined ? -1 : add(at(t), 0);
    crossings.set(key, found);
    return found;
  };

  // Where the function comes to 0 without changing sign between two samples.
  // Two sheets of the surface closer together than that count as one.
  const touches = new Map<number, number>();
  /** The grid points beside a touch. */
  const beside = new Uint8Array(count);
  /**
   * Notes where the function comes to 0 between `p` and `q`, if it does. `most`
   * is the largest value on the line through them, as far as one past each.
   */
  const touchBetween = (p: number, q: number, most: number) => {
    const sign = values[p]! > 0 ? 1 : -1;
    const { at, value } = between(p, q);
    const height = (t: number) => {
      const found = sign * value(t);
      return Number.isNaN(found) ? Infinity : found;
    };
    // The function can turn more than once on the way, so the lowest of a few
    // places says where to look.
    let lowest = 0;
    let least = height(0);
    for (let k = 1; k <= tries; k++) {
      const found = height(k / tries);
      if (found < least) [lowest, least] = [k / tries, found];
    }
    if (least > 0.05 * most) return;
    const ratio = (Math.sqrt(5) - 1) / 2;
    let from = Math.max(lowest - 1 / tries, 0);
    let to = Math.min(lowest + 1 / tries, 1);
    let [a, b] = [to - ratio * (to - from), from + ratio * (to - from)];
    let [atA, atB] = [height(a), height(b)];
    for (let i = 0; i < 36 && Math.min(atA, atB) > 0; i++) {
      if (atA < atB) {
        [to, b, atB] = [b, a, atA];
        a = to - ratio * (to - from);
        atA = height(a);
      } else {
        [from, a, atA] = [a, b, atB];
        b = from + ratio * (to - from);
        atB = height(b);
      }
    }
    const [t, reached] = atA < atB ? [a, atA] : [b, atB];
    if (reached > 1e-6 * most) return;
    // Past 0 at a pole is no place it comes to 0.
    if (reached < 0 && zeroOf((k) => height(k * t)) === undefined) return;
    touches.set(edgeKey(p, q), add(at(t), 0));
    beside[p] = beside[q] = 1;
  };
  for (let way = 1; way < 8; way++) {
    const [di, dj, dk] = [way & 1, (way >> 1) & 1, way >> 2];
    const by = (di * ny + dj) * nz + dk;
    for (let i = 0; i + di < nx; i++) {
      for (let j = 0; j + dj < ny; j++) {
        for (let k = 0; k + dk < nz; k++) {
          const p = (i * ny + j) * nz + k;
          const [atP, atQ] = [values[p]!, values[p + by]!];
          if (!(atP * atQ > 0) || leftOut?.[p]) continue;
          const isFirst = i < di || j < dj || k < dk;
          const isLast =
            i + 2 * di >= nx || j + 2 * dj >= ny || k + 2 * dk >= nz;
          const [low, high] = [Math.abs(atP), Math.abs(atQ)];
          const before = isFirst ? 0 : values[p - by]!;
          const after = isLast ? 0 : values[p + 2 * by]!;
          const most = Math.max(low, high, Math.abs(before), Math.abs(after));
          // One that comes to 0 between them is well under its values around.
          if (Math.min(low, high) > 0.2 * most || !Number.isFinite(most)) {
            continue;
          }
          // Most are small from crossing 0 just beside this.
          if ((low < high ? before : after) * atP < 0) continue;
          touchBetween(p, p + by, most);
        }
      }
    }
  }

  const corners: number[] = [];
  /**
   * Adds the triangle or two through the places on the edges between two sides
   * of a tetrahedron, facing `ahead`, if there's one on every edge.
   */
  const addSheet = (
    ahead: readonly number[],
    behind: readonly number[],
    placeOn: (p: number, q: number) => number | undefined,
  ): boolean => {
    const [one, other] = ahead.length === 1 ? [ahead, behind] : [behind, ahead];
    // In order around the sheet.
    const edges: [number, number][] =
      one.length === 1
        ? other.map((q) => [one[0]!, q])
        : [
            [one[0]!, other[0]!],
            [one[0]!, other[1]!],
            [one[1]!, other[1]!],
            [one[1]!, other[0]!],
          ];
    const found: number[] = [];
    for (const [p, q] of edges) {
      const on = placeOn(p, q);
      if (on === undefined || on < 0) return false;
      found.push(on);
    }
    const middle = (of: readonly number[], axis: number) =>
      of.reduce((sum, p) => sum + placeOf(p)[axis]!, 0) / of.length;
    const facing = [0, 1, 2].map(
      (axis) => middle(ahead, axis) - middle(behind, axis),
    ) as unknown as Three;
    for (let i = 1; i + 1 < found.length; i++) {
      const [a, b, c] = [found[0]!, found[i]!, found[i + 1]!];
      const flat = flatOf(a, b, c);
      if (!flat) continue;
      if (dot(flat, facing) > 0) corners.push(a, b, c);
      else corners.push(a, c, b);
    }
    return true;
  };
  const flatOf = (a: number, b: number, c: number) =>
    faceNormal([...placeOf(a), ...placeOf(b), ...placeOf(c)], [0, 1, 2]);

  /** Adds the surface in a tetrahedron whose corners all have values. */
  const cross = (four: Four) => {
    const over = four.filter((p) => valueOf(p) > 0);
    if (over.length > 0 && over.length < 4) {
      const under = four.filter((p) => !(valueOf(p) > 0));
      addSheet(over, under, crossingOf);
      return;
    }
    // Every corner is beside each sheet through it.
    if (!four.every((p) => p < count && beside[p] === 1)) return;
    const touchOn = (p: number, q: number) => touches.get(edgeKey(p, q));
    for (const [some, rest] of splits) {
      const [ahead, behind] = [some, rest].map((side) =>
        side.map((i) => four[i]!),
      ) as [number[], number[]];
      if (addSheet(ahead, behind, touchOn)) return;
    }
  };
  /** Adds the surface in a tetrahedron, up to where there are no values. */
  const crossValued = (four: Four) => {
    const valued = four.filter((p) => Number.isFinite(valueOf(p)));
    if (valued.length === 4) return cross(four);
    if (valued.length === 0) return;
    const none = four.filter((p) => !Number.isFinite(valueOf(p)));
    const [a, b, c] = valued as [number, number, number];
    const end = (p: number, i: number) => endOf(p, none[i]!);
    if (valued.length === 1) {
      return cross([a, end(a, 0), end(a, 1), end(a, 2)]);
    }
    const parts =
      valued.length === 2
        ? prismTetrahedra([a, end(a, 0), end(a, 1)], [b, end(b, 0), end(b, 1)])
        : prismTetrahedra([a, b, c], [end(a, 0), end(b, 0), end(c, 0)]);
    for (const part of parts) cross(part);
  };

  const box = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i + 1 < nx; i++) {
    for (let j = 0; j + 1 < ny; j++) {
      for (let k = 0; k + 1 < nz; k++) {
        if (leftOut?.[(i * ny + j) * nz + k]) continue;
        let [over, under, near] = [0, 0, 0];
        for (let c = 0; c < 8; c++) {
          const g =
            ((i + (c & 1)) * ny + j + ((c >> 1) & 1)) * nz + k + (c >> 2);
          box[c] = g;
          near += beside[g]!;
          const value = values[g]!;
          if (!Number.isFinite(value)) continue;
          if (value > 0) over++;
          else under++;
        }
        if (over + under === 0) continue;
        const isPlain = over === 8 || under === 8;
        if (isPlain && near < 4) continue;
        for (const tetrahedron of boxTetrahedra) {
          crossValued(tetrahedron.map((c) => box[c]!) as unknown as Four);
        }
      }
    }
  }

  const slopeAt = ([x, y, z]: Three): Three | undefined => {
    const away = 1e-4 * cell;
    return unit([
      valueAt(x + away, y, z) - valueAt(x - away, y, z),
      valueAt(x, y + away, z) - valueAt(x, y - away, z),
      valueAt(x, y, z + away) - valueAt(x, y, z - away),
    ]);
  };
  const touched = new Set(touches.values());
  const positions: number[] = [];
  const normals: number[] = [];
  const triangles: number[] = [];
  /** The vertex at each point for triangles facing its normal, and against. */
  const vertices = new Map<number, { normal: Three; numbers: number[] }>();
  const addVertex = (p: number, normal: Three) => {
    positions.push(...placeOf(p));
    normals.push(...normal);
    return positions.length / 3 - 1;
  };
  for (let i = 0; i < corners.length; i += 3) {
    const three = corners.slice(i, i + 3) as [number, number, number];
    const flat = flatOf(...three)!;
    for (const p of three) {
      let vertex = vertices.get(p);
      if (!vertex) {
        // The slope is 0 at a touch, and points across the surface beside it.
        const from = placeOf(p);
        const by = touched.has(p) ? 1e-2 * cell : 0;
        const normal = slopeAt(
          from.map((t, axis) => t + by * flat[axis]!) as unknown as Three,
        );
        vertex = { normal: normal ?? flat, numbers: [-1, -1] };
        vertices.set(p, vertex);
      }
      const { normal, numbers } = vertex;
      const facing = dot(normal, flat);
      // Along a crease the slope says nothing of how the triangle faces.
      if (Math.abs(facing) < 0.3) {
        triangles.push(addVertex(p, flat));
        continue;
      }
      const against = facing < 0 ? 1 : 0;
      if (numbers[against]! < 0) {
        numbers[against] = addVertex(
          p,
          against ? (normal.map((t) => -t) as unknown as Three) : normal,
        );
      }
      triangles.push(numbers[against]!);
    }
  }
  return {
    positions: new Float64Array(positions),
    normals: new Float32Array(normals),
    triangles: new Uint32Array(triangles),
  };
}
