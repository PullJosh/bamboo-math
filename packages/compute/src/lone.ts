import type { Field } from "./bounds.js";
import { distance, type Place } from "./along.js";
import type { Three } from "./tetrahedra.js";

// Where a function of three variables is 0 only at points, or along lines, with
// no surface through them, as |x| + |z| is along an axis. It comes down to 0
// from the same side all around, so they're looked for from the samples that
// are nearer 0 than those around them.

/** The points and lines a function is 0 at, from {@link loneZeros}. */
export interface LoneZeros {
  readonly points: readonly Place[];
  readonly lines: readonly (readonly Place[])[];
}

/** The most samples that are looked from. */
const mostLooks = 4000;

/** The ways to go from a place, along each pair of axes, and all three. */
const waysAcross = (axes: readonly number[]): Three[] => {
  const ways: Three[] = [];
  for (let n = 0; n < 27; n++) {
    const way = [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9)].map(
      (t) => t - 1,
    ) as unknown as Three;
    const stays = way.every((t, axis) => t === 0 || axes.includes(axis));
    if (stays && way.some((t) => t !== 0)) ways.push(way);
  }
  return ways;
};

/**
 * Finds where `field`, with `values` on the grid at `lines`, is 0 apart from
 * the surface with vertices at `surface`.
 */
export function loneZeros(
  field: Field,
  lines: readonly [readonly number[], readonly number[], readonly number[]],
  values: Float64Array,
  surface: Float64Array,
): LoneZeros {
  const [nx, ny, nz] = lines.map((line) => line.length) as [
    number,
    number,
    number,
  ];
  const by = [ny * nz, nz, 1] as const;
  const counts = [nx, ny, nz] as const;
  const indexOf = (axis: number, t: number) => {
    const line = lines[axis]!;
    let [low, high] = [0, line.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (line[middle]! <= t) low = middle;
      else high = middle;
    }
    return low;
  };
  // Samples beside the surface are near 0 for that.
  const besideSurface = new Uint8Array(nx * ny * nz);
  for (let i = 0; i < surface.length; i += 3) {
    const cell = [0, 1, 2].map((axis) => indexOf(axis, surface[i + axis]!));
    for (let n = 0; n < 64; n++) {
      const at = [n & 3, (n >> 2) & 3, n >> 4].map(
        (d, axis) => cell[axis]! + d - 1,
      );
      if (at.some((t, axis) => t < 0 || t >= counts[axis]!)) continue;
      besideSurface[at.reduce((g, t, axis) => g + t * by[axis]!, 0)] = 1;
    }
  }

  let looks = 0;
  /** The 0 nearest a sample going down from it along `axes`, if there's one. */
  const zeroFrom = (
    [i, j, k]: Three,
    axes: readonly number[],
    ways: readonly Three[],
  ): Place | undefined => {
    const g = i * by[0] + j * by[1] + k;
    const value = values[g]!;
    if (!Number.isFinite(value) || besideSurface[g]) return undefined;
    const side = Math.sign(value) || 1;
    let most = 0;
    const index = [i, j, k];
    for (const way of ways) {
      const next = index.map((t, axis) => t + way[axis]!);
      if (next.some((t, axis) => t < 0 || t >= counts[axis]!)) continue;
      const beside = values[next.reduce((sum, t, a) => sum + t * by[a]!, 0)]!;
      if (Number.isNaN(beside)) continue;
      if (beside * side < Math.abs(value)) return undefined;
      most = Math.max(most, Math.abs(beside));
    }
    // Far from 0 for how it changes around here, it doesn't come down to it.
    if (most === 0 || Math.abs(value) > 0.75 * most) return undefined;
    if (++looks > mostLooks) return undefined;

    const height = (at: Place) => {
      const found = field(at) * side;
      return Number.isNaN(found) ? Infinity : found;
    };
    const start = index.map((t, axis) => lines[axis]![t]!);
    const cell = axes.map((axis) => {
      const line = lines[axis]!;
      const t = index[axis]!;
      return line[t + 1] === undefined
        ? line[t]! - line[t - 1]!
        : line[t + 1]! - line[t]!;
    });
    let place = start;
    let least = height(place);
    // Down by whichever way goes lowest, in smaller steps when none does.
    for (let size = 0.5, n = 0; size > 1e-10 && n < 400 && least > 0; n++) {
      let best: number[] | undefined;
      for (const way of ways) {
        const next = [...place];
        axes.forEach(
          (axis, a) => (next[axis]! += way[axis]! * size * cell[a]!),
        );
        const found = height(next);
        if (found < least) [best, least] = [next, found];
      }
      if (best) place = best;
      else size /= 2;
    }
    const isNear = axes.every(
      (axis, a) => Math.abs(place[axis]! - start[axis]!) <= 1.5 * cell[a]!,
    );
    // Past 0 is through a surface.
    return isNear && least >= 0 && least <= 1e-7 * most ? place : undefined;
  };

  const found: Place[][] = [];
  const size = (axis: number, i: number) => {
    const line = lines[axis]!;
    return (line[i + 1] ?? line[i]!) - line[Math.max(i - 1, 0)]!;
  };
  for (const across of [0, 1, 2]) {
    const axes = [0, 1, 2].filter((axis) => axis !== across);
    const [a, b] = axes as [number, number];
    const ways = waysAcross(axes);
    /** The lines still going, with the last place on each. */
    let going: Place[][] = [];
    for (let i = 0; i < counts[across]!; i++) {
      const here: Place[] = [];
      for (let j = 0; j < counts[a]!; j++) {
        for (let k = 0; k < counts[b]!; k++) {
          const index = [0, 0, 0];
          [index[across], index[a], index[b]] = [i, j, k];
          const zero = zeroFrom(index as unknown as Three, axes, ways);
          if (!zero) continue;
          const reach = 0.01 * size(across, i);
          if (!here.some((at) => distance(at, zero) < reach)) here.push(zero);
        }
      }
      // It goes on to the nearest place in the next slice, no steeper than 45°,
      // past which it's found across another axis.
      const next: Place[][] = [];
      for (const at of here) {
        const line = going
          .filter((each) => distance(each.at(-1)!, at) < 1.6 * size(across, i))
          .sort((p, q) => distance(p.at(-1)!, at) - distance(q.at(-1)!, at))[0];
        if (line) {
          going = going.filter((each) => each !== line);
          line.push(at);
          next.push(line);
        } else {
          const started = [at];
          found.push(started);
          next.push(started);
        }
      }
      going = next;
    }
  }
  const joined = found.filter((line) => line.length > 1);

  const every = waysAcross([0, 1, 2]);
  const points: Place[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) {
        const zero = zeroFrom([i, j, k], [0, 1, 2], every);
        if (!zero) continue;
        const cell = Math.max(size(0, i), size(1, j), size(2, k));
        const isKnown = (at: Place) => distance(at, zero) < cell;
        if (!points.some(isKnown) && !joined.flat().some(isKnown)) {
          points.push(zero);
        }
      }
    }
  }
  return { points, lines: joined };
}
