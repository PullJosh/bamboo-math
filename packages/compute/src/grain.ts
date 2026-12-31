import type { Area } from "./crowded.js";

// Which way the lines of a function's zeros run where they're too close
// together to see, and how evenly they're spaced. Lines drawn wide enough cover
// everything where they're even, but where they come in pairs, as a wave's do
// near its ends, there's a gap beside each pair. So the gaps can be drawn at a
// size that can be seen: along the lines, and as wide as they are for the waves.
//
// Both are measured from the function at irregular places around each point of a
// coarse grid. Then every point gets a phase, which goes up by 1 from one
// wave drawn to the next and stays the same along the lines.

/**
 * `GrainOptions` asks {@link compileRegion} to say which way lines run where
 * they're too close together to see, and sets how large to draw them.
 *
 * You only need this for equations and inequalities such as
 * `sin(x² + y²) = cos(xy)`, whose lines get closer and closer together. Without
 * it, you'd fill those places with a flat color. With it, you can draw stripes
 * that follow the real lines but are wide enough to see. Pass it as the last
 * argument to the function that `compileRegion` returns, and get a
 * {@link RegionGrain} back.
 */
export interface GrainOptions {
  /**
   * How far apart to draw the stripes, from the start of one to the start of the
   * next, in the units of the graph's variables. A few pixels' worth works well.
   */
  readonly long: number;
  /**
   * How far to go past the edges of the filled places, in the same units. Half the
   * width of your lines makes them match the lines drawn beside them. Pass `0` to
   * stop exactly at the edges.
   */
  readonly past: number;
}

/**
 * A `RegionGrain` tells you how to draw stripes where the lines of an equation
 * such as `sin(x² + y²) = cos(xy)` are too close together to see. You get one
 * from {@link compileRegion} when you pass {@link GrainOptions}.
 *
 * It's a list of triangles, with two values at each vertex for a shader to blend
 * between:
 *
 * - The **phase** counts stripes. It goes up by 1 from each stripe to the next
 *   and stays the same along a stripe, so its fractional part says where you are
 *   within one.
 * - The **share** says where gaps go. The real lines often come in pairs with a
 *   wider gap between one pair and the next, and this keeps those gaps in the
 *   picture.
 *
 * Where the lines don't run in any one direction, as where they cross each
 * other, the phase is `0` and the share is `0.5` all over. Fill those places
 * evenly.
 */
export interface RegionGrain {
  /**
   * The vertices, as two numbers each: the values of the two variables, in the
   * order you gave their names.
   */
  readonly positions: Float64Array;
  /**
   * How many stripes there are up to each vertex, counted from some fixed place.
   * Only the differences matter.
   */
  readonly phases: Float64Array;
  /**
   * How much of each stripe lies on one side of the real line, from 0 to 1, for
   * each vertex. At `0.5` the lines are evenly spaced. Above that, leave the wide
   * gaps around whole-number phases. Below it, leave them halfway between whole
   * numbers.
   */
  readonly shares: Float64Array;
  /** The triangles, as three vertex numbers each. They can overlap. */
  readonly triangles: Uint32Array;
}

/** The size of the grid's cells, in waves. */
const cellSize = 2;
/** How many places around a point its direction is from, and how far away. */
const slopes = 24;
const slopeReach = 1;
/** The longest step to measure a slope with, in waves drawn. */
const firstStep = 1e-3;
/** The shortest, for the size of the numbers: any less is mostly rounding. */
const leastStep = 1e-12;
/** How many places across the lines the share is from, and how far away. */
const depths = 96;
const depthReach = 2;
/** How nearly all lines have to go one way to say that they go that way. */
const mostlyOneWay = 0.85;
/** How much more it matters that phases follow the lines than their spacing. */
const following = 30;
const mostSteps = 300;

/** Irregular numbers from 0 to 1, the same each time. */
const irregular = (() => {
  let seed = 11;
  return Array.from(
    { length: 2 * slopes + depths },
    () => (seed = (seed * 48271) % 2147483647) / 2147483647,
  );
})();

/** Measures the grain of where `f` is 0 in `areas`. */
export function grainOf(
  f: (u: number, v: number) => number,
  areas: readonly Area[],
  { long, past }: GrainOptions,
): RegionGrain {
  const size = cellSize * long;
  // The pieces of the areas in each cell of a grid that's the same for any range.
  const pieces: { i: number; j: number; from: Pair; to: Pair }[] = [];
  let [lowI, lowJ, highI, highJ] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [[u0, v0], [u1, v1]] of areas) {
    const [left, right] = [u0 - past, u1 + past];
    const [bottom, top] = [v0 - past, v1 + past];
    for (let i = Math.floor(left / size); i * size < right; i++) {
      for (let j = Math.floor(bottom / size); j * size < top; j++) {
        const from: Pair = [
          Math.max(left, i * size),
          Math.max(bottom, j * size),
        ];
        const to: Pair = [
          Math.min(right, (i + 1) * size),
          Math.min(top, (j + 1) * size),
        ];
        // Rounding can put an area's end in a cell it only touches.
        if (!(from[0] < to[0] && from[1] < to[1])) continue;
        pieces.push({ i, j, from, to });
        [lowI, highI] = [Math.min(lowI, i), Math.max(highI, i)];
        [lowJ, highJ] = [Math.min(lowJ, j), Math.max(highJ, j)];
      }
    }
  }
  const nv = highJ - lowJ + 2;
  const count = pieces.length === 0 ? 0 : (highI - lowI + 2) * nv;
  const pointOf = (i: number, j: number) => (i - lowI) * nv + j - lowJ;
  const isUsed = new Uint8Array(count);
  const isCell = new Uint8Array(count);
  for (const { i, j } of pieces) {
    const p = pointOf(i, j);
    isCell[p] = 1;
    for (const by of [0, 1, nv, nv + 1]) isUsed[p + by] = 1;
  }

  // The direction across the lines at each point, or 0 and 0 where they don't
  // go one way, and the share.
  const across = new Float64Array(2 * count);
  let shares = new Float64Array(count).fill(0.5);
  for (let p = 0; p < count; p++) {
    if (!isUsed[p]) continue;
    const u = (Math.floor(p / nv) + lowI) * size;
    const v = ((p % nv) + lowJ) * size;
    const way = directionAt(f, u, v, long);
    if (!way) continue;
    across.set(way, 2 * p);
    shares[p] = shareAt(f, u, v, way, long);
  }
  const { phases, isWaved } = phasesOf(
    across,
    isCell,
    nv,
    [lowI, lowJ],
    size / long,
  );

  // Shares are the same across the lines but for what few samples can tell.
  for (let pass = 0; pass < 6; pass++) {
    const evened = shares.slice();
    for (let p = 0; p < count; p++) {
      const [x, y] = [across[2 * p]!, across[2 * p + 1]!];
      if (x === 0 && y === 0) continue;
      let [sum, weight] = [2 * shares[p]!, 2];
      for (const way of [-1, 1]) {
        const [i, j] = [Math.floor(p / nv) + way * x, (p % nv) + way * y];
        const [i0, j0] = [Math.floor(i), Math.floor(j)];
        const q = i0 * nv + j0;
        if (i0 < 0 || j0 < 0 || j0 + 1 >= nv || q + nv + 1 >= count) continue;
        if (!isWaved[q]) continue;
        sum += between(shares, q, nv, i - i0, j - j0);
        weight++;
      }
      evened[p] = sum / weight;
    }
    shares = evened;
  }

  const found = {
    positions: new Float64Array(8 * pieces.length),
    phases: new Float64Array(4 * pieces.length),
    shares: new Float64Array(4 * pieces.length).fill(0.5),
    triangles: new Uint32Array(6 * pieces.length),
  };
  for (const [n, { i, j, from, to }] of pieces.entries()) {
    const p = pointOf(i, j);
    for (let k = 0; k < 4; k++) {
      const [u, v] = [k & 1 ? to[0] : from[0], k & 2 ? to[1] : from[1]];
      found.positions.set([u, v], 2 * (4 * n + k));
      if (!isWaved[p]) continue;
      const [s, t] = [u / size - i, v / size - j];
      found.phases[4 * n + k] = between(phases, p, nv, s, t);
      found.shares[4 * n + k] = between(shares, p, nv, s, t);
    }
    found.triangles.set(
      [0, 1, 3, 0, 3, 2].map((k) => 4 * n + k),
      6 * n,
    );
  }
  return found;
}

/** Several grains as one, or nothing if there are none. */
export function joinedGrain(
  grains: readonly RegionGrain[],
): RegionGrain | undefined {
  if (grains.length < 2) return grains[0];
  const joined = (part: "positions" | "phases" | "shares") =>
    new Float64Array(grains.flatMap((grain) => [...grain[part]]));
  let first = 0;
  const triangles = grains.flatMap((grain) => {
    const own = Array.from(grain.triangles, (p) => p + first);
    first += grain.phases.length;
    return own;
  });
  return {
    positions: joined("positions"),
    phases: joined("phases"),
    shares: joined("shares"),
    triangles: new Uint32Array(triangles),
  };
}

type Pair = readonly [number, number];

/** What's part of the way across the cell at `p`, from its four corners. */
function between(
  values: Float64Array,
  p: number,
  nv: number,
  s: number,
  t: number,
): number {
  const [a, b] = [values[p]!, values[p + 1]!];
  const [c, d] = [values[p + nv]!, values[p + nv + 1]!];
  return (1 - s) * ((1 - t) * a + t * b) + s * ((1 - t) * c + t * d);
}

/**
 * The direction `f` changes in around a place, as a unit vector, if it's nearly
 * the same throughout, either way.
 */
function directionAt(
  f: (u: number, v: number) => number,
  u: number,
  v: number,
  long: number,
): Pair | undefined {
  const least = leastStep * Math.max(Math.abs(u), Math.abs(v), long);
  let step = firstStep * long;
  let [xx, xy, yy] = [0, 0, 0];
  for (let k = 0; k < slopes; k++) {
    const away =
      slopeReach * long * Math.sqrt((k + irregular[2 * k]!) / slopes);
    const turn = 2 * Math.PI * irregular[2 * k + 1]!;
    const [a, b] = [u + away * Math.cos(turn), v + away * Math.sin(turn)];
    const here = f(a, b);
    const change = (by: number): Pair => [
      f(a + by, b) - here,
      f(a, b + by) - here,
    ];
    // Steps are short enough where parts of one change it by as much of what
    // the whole does. Several are tried, as a step of nearly whole waves can
    // have a part that is too. The next place starts from what did here.
    let [x, y] = [0, 0];
    for (let by = step; by > least; by /= 8) {
      const whole = change(by);
      const enough = 0.02 * Math.hypot(...whole);
      const isEven = [0.5, 0.382, 0.17].every((part) => {
        const [p, q] = change(part * by);
        return Math.hypot(part * whole[0] - p, part * whole[1] - q) <= enough;
      });
      if (isEven) {
        [x, y] = whole;
        step = by;
        break;
      }
    }
    const size = x * x + y * y;
    if (!(size > 0 && size < Infinity)) continue;
    xx += (x * x) / size;
    xy += (x * y) / size;
    yy += (y * y) / size;
  }
  const all = xx + yy;
  const apart = Math.hypot(xx - yy, 2 * xy);
  if (!(all > slopes / 4) || apart < mostlyOneWay * all) return undefined;
  const turn = Math.atan2(2 * xy, xx - yy) / 2;
  return [Math.cos(turn), Math.sin(turn)];
}

/** How much of what's across the lines at a place `f` is over 0 in. */
function shareAt(
  f: (u: number, v: number) => number,
  u: number,
  v: number,
  [x, y]: Pair,
  long: number,
): number {
  let [over, all] = [0, 0];
  for (let k = 0; k < depths; k++) {
    const part = (2 * (k + irregular[2 * slopes + k]!)) / depths - 1;
    const by = part * depthReach * long;
    const value = f(u + by * x, v + by * y);
    if (Number.isNaN(value)) continue;
    // Less the farther away, so that part of a wave at the ends hardly counts.
    const weight = 1 + Math.cos(Math.PI * part);
    all += weight;
    if (value > 0) over += weight;
  }
  return all > 0 ? over / all : 0.5;
}

/**
 * The phase at each point of a grid, from the directions across the lines, and
 * the cells where it follows them. `first` is where the grid starts, and `pull`
 * how many waves there are across a cell.
 */
function phasesOf(
  across: Float64Array,
  isCell: Uint8Array,
  nv: number,
  first: Pair,
  pull: number,
): { phases: Float64Array; isWaved: Uint8Array } {
  const count = isCell.length;
  const phases = new Float64Array(count);
  const isWaved = new Uint8Array(count);
  const corners = [0, 1, nv, nv + 1];
  for (let p = 0; p < count; p++) {
    if (!isCell[p]) continue;
    if (corners.every((by) => across[2 * (p + by)] || across[2 * (p + by) + 1]))
      isWaved[p] = 1;
  }

  // A direction and its opposite say the same, so each is turned to agree with
  // the one it's reached from, and phases are added up on the way.
  const part = new Int32Array(count).fill(-1);
  const parts: number[][] = [];
  for (let start = 0; start < count; start++) {
    if (!isWaved[start] || part[start]! >= 0) continue;
    const points = [start];
    part[start] = parts.length;
    for (const p of points) {
      for (const [by, axis] of [
        [nv, 0],
        [-nv, 0],
        [1, 1],
        [-1, 1],
      ] as const) {
        const q = p + by;
        if (q < 0 || q >= count || part[q]! >= 0) continue;
        // Both on an edge of a cell that's waved.
        const least = Math.min(p, q);
        const beside = axis === 0 ? 1 : nv;
        if (!isWaved[least] && !(least >= beside && isWaved[least - beside])) {
          continue;
        }
        const dot =
          across[2 * p]! * across[2 * q]! +
          across[2 * p + 1]! * across[2 * q + 1]!;
        if (dot < 0) {
          across[2 * q]! *= -1;
          across[2 * q + 1]! *= -1;
        }
        const along = (across[2 * p + axis]! + across[2 * q + axis]!) / 2;
        phases[q] = phases[p]! + Math.sign(by) * along * pull;
        part[q] = parts.length;
        points.push(q);
      }
    }
    parts.push(points);
  }

  // Each half of a cell pulls the phases at its corners into line.
  const halves: number[] = [];
  const ways: number[] = [];
  for (let p = 0; p < count; p++) {
    if (!isWaved[p]) continue;
    let [x, y] = [0, 0];
    for (const by of corners) {
      x += across[2 * (p + by)]!;
      y += across[2 * (p + by) + 1]!;
    }
    const length = Math.hypot(x, y);
    // All four have to agree, which they can't around where lines meet.
    if (length < 3.6) {
      isWaved[p] = 0;
      continue;
    }
    // Each as a corner, and the ones beside it along each axis.
    halves.push(p, p + nv, p + 1, p + nv + 1, p + 1, p + nv);
    ways.push(x / length, y / length);
  }
  /** What the halves pull toward, less what `values` have, for each point. */
  const pulls = (values: Float64Array, target: number, into: Float64Array) => {
    into.fill(0);
    for (let h = 0; 3 * h < halves.length; h++) {
      const [p, a, b] = [
        halves[3 * h]!,
        halves[3 * h + 1]!,
        halves[3 * h + 2]!,
      ];
      const sign = h % 2 === 0 ? 1 : -1;
      const [x, y] = [ways[2 * (h >> 1)]!, ways[2 * (h >> 1) + 1]!];
      const byU = sign * (values[a]! - values[p]!);
      const byV = sign * (values[b]! - values[p]!);
      const over = target - (byU * x + byV * y);
      const beside = -following * (byV * x - byU * y);
      const [toU, toV] = [
        sign * (over * x - beside * y),
        sign * (over * y + beside * x),
      ];
      into[a]! += toU;
      into[b]! += toV;
      into[p]! -= toU + toV;
    }
    return into;
  };
  // By conjugate gradients, which stop at once where the lines are straight.
  const left = pulls(phases, pull, new Float64Array(count));
  const toward = left.slice();
  const moved = new Float64Array(count);
  const dot = (a: Float64Array, b: Float64Array) => {
    let sum = 0;
    for (let p = 0; p < count; p++) sum += a[p]! * b[p]!;
    return sum;
  };
  let off = dot(left, left);
  const enough = 1e-6 * Math.max(halves.length, 1);
  for (let step = 0; step < mostSteps && off > enough; step++) {
    pulls(toward, 0, moved);
    const by = off / -dot(toward, moved);
    if (!Number.isFinite(by)) break;
    for (let p = 0; p < count; p++) {
      phases[p]! += by * toward[p]!;
      left[p]! += by * moved[p]!;
    }
    const next = dot(left, left);
    for (let p = 0; p < count; p++) {
      toward[p] = left[p]! + (next / off) * toward[p]!;
    }
    off = next;
  }

  // Solid where phases can't follow the lines, or are far too close together.
  for (let c = 0; 6 * c < halves.length; c++) {
    const p = halves[6 * c]!;
    const [x, y] = [ways[2 * c]!, ways[2 * c + 1]!];
    const [a, b] = [phases[p]!, phases[p + 1]!];
    const [d, e] = [phases[p + nv]!, phases[p + nv + 1]!];
    const [byU, byV] = [(d + e - a - b) / 2 / pull, (b + e - a - d) / 2 / pull];
    const over = byU * x + byV * y;
    const beside = Math.abs(byV * x - byU * y);
    if (!(over > 0.4 && over < 2 && beside < 0.15 * over)) isWaved[p] = 0;
  }
  // Straight lines' phases are counted from 0, 0, so that they stay where they
  // are when the range moves. Whole waves are left out, to keep them small.
  for (const points of parts) {
    let sum = 0;
    for (const p of points) {
      const [i, j] = [Math.floor(p / nv) + first[0], (p % nv) + first[1]];
      const [x, y] = [across[2 * p]!, across[2 * p + 1]!];
      sum += phases[p]! - pull * (x * i + y * j);
    }
    const by = sum / points.length;
    const whole = Math.round(phases[points[0]!]! - by);
    for (const p of points) phases[p]! -= by + whole;
  }
  return { phases, isWaved };
}
