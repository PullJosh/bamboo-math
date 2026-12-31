import type { Range } from "./range.js";

// Where a curve goes up and down more often than it's sampled. Joining the
// samples there draws a pattern that's only from where they happen to land. So
// it's found as the band the curve fills instead: from its lowest value to its
// highest, at each place.

/**
 * A `BandPoint` says how far up and down a curve reaches near one place, where
 * it waves too fast to draw as a line. A list of them outlines an area to fill.
 * You get them in the `bands` of a {@link CurveSample}.
 */
export interface BandPoint {
  /** The value of the curve's variable, usually the x-coordinate. */
  readonly t: number;
  /** The curve's lowest value there, or `-Infinity`. */
  readonly low: number;
  /** The curve's highest value there, or `Infinity`. */
  readonly high: number;
}

/** How many places in a step are looked at for turns, and for the extremes. */
const looks = 8;
const depths = 64;

/**
 * A curve is dense where it turns this many times within this many steps to
 * each side: about once every two steps. A line drawn five steps wide, as a
 * graph's is with two steps to a pixel, leaves nothing uncovered there.
 */
const nearby = 4;
const mostTurns = 4;

/** Steps to each side whose values a place in a band takes in. */
const widening = 2;

/** The fewest turns in a band. Fewer close together are drawn as they are. */
const fewest = 6;

/**
 * Parts of a step, one at an irregular place in each of `count` equal ones. A
 * curve can be in time with any regular places, however dense it is, and seem
 * calm at them. They're the same each time, so a graph is too.
 */
const spread = (count: number) => {
  let seed = 1;
  return Array.from({ length: count }, (_, i) => {
    seed = (seed * 48271) % 2147483647;
    return (i + seed / 2147483647) / count;
  });
};
const lookAt = spread(looks);
const depthAt = spread(depths);

/** The places a value turns back, going from one of `points` to the next. */
function turnsIn(points: readonly { t: number; v: number }[]): number[] {
  const turns: number[] = [];
  let going = 0;
  let last: { t: number; v: number } | undefined;
  for (const point of points) {
    if (!Number.isFinite(point.v)) continue;
    if (last) {
      const by = point.v - last.v;
      // What rounding leaves of sin²x + cos²x − 1 isn't the curve turning.
      const size = Math.max(Math.abs(point.v), Math.abs(last.v));
      const noise = Math.max(1e-12 * size, 1e-14);
      if (Math.abs(by) <= noise) continue;
      if (going !== 0 && Math.sign(by) !== going) turns.push(last.t);
      going = Math.sign(by);
    }
    last = point;
  }
  return turns;
}

/** Where a curve is too dense for its samples, and where it nearly is. */
export interface Bands {
  /** The bands, in order. Each is as wide as its points go. */
  readonly bands: readonly (readonly BandPoint[])[];
  /** More places to sample at, where the curve turns every few steps. */
  readonly between: readonly number[];
}

/**
 * Finds the bands of `f` between the places `ts`. `range` bounds its values
 * between two places, which finds turns hidden between samples that seem calm
 * because they're in time with it. `isAll` is whether `f` has a value wherever
 * `range` says.
 */
export function bandsIn(
  f: (t: number) => number,
  range: ((from: number, to: number) => Range) | undefined,
  ts: readonly number[],
  isAll: boolean,
): Bands {
  const count = ts.length - 1;
  const values = ts.map(f);
  const turnedAt = turnsIn(ts.map((t, i) => ({ t, v: values[i]! })));
  /** How many of the sorted `places` are from `from` to `to`. */
  const countBetween = (places: readonly number[], from: number, to: number) =>
    firstFrom(places, to, true) - firstFrom(places, from, false);
  const cell = (i: number) =>
    [ts[Math.max(i, 0)]!, ts[Math.min(i, count)]!] as const;

  // Look closer wherever the curve may do more than the samples show.
  const looked = new Map<number, { t: number; v: number }[]>();
  for (let i = 0; i < count; i++) {
    const [from, to] = [ts[i]!, ts[i + 1]!];
    // Beside a turn, so that it's drawn as high as it goes.
    const isAtTurn =
      countBetween(turnedAt, cell(i - 1)[0], cell(i + 2)[1]) >= 1 &&
      countBetween(turnedAt, cell(i - 16)[0], cell(i + 17)[1]) >= 2;
    const isBusy =
      isAtTurn || countBetween(turnedAt, cell(i - 4)[0], cell(i + 5)[1]) >= 3;
    if (!isBusy) {
      if (!range) continue;
      const { low, high } = range(from, to);
      if (!(low < high)) continue;
      let [least, most] = [Infinity, -Infinity];
      for (let k = Math.max(i - 1, 0); k <= Math.min(i + 2, count); k++) {
        const value = values[k]!;
        if (!Number.isFinite(value)) continue;
        least = Math.min(least, value);
        most = Math.max(most, value);
      }
      if (high - low <= 2 * (most - least)) continue;
    }
    looked.set(
      i,
      lookAt.map((part) => {
        const t = from + part * (to - from);
        return { t, v: f(t) };
      }),
    );
  }
  if (looked.size === 0) return { bands: [], between: [] };

  const all: { t: number; v: number }[] = [];
  for (let i = 0; i <= count; i++) {
    all.push({ t: ts[i]!, v: values[i]! }, ...(looked.get(i) ?? []));
  }
  const turns = turnsIn(all);
  const isDense = Array.from({ length: count }, (_, i) => {
    // The steps at the ends of the range can be shorter.
    const [before, after] = [cell(i - 1)[0], cell(i + 2)[1]];
    const step = Math.max(
      ts[i]! - before,
      ts[i + 1]! - ts[i]!,
      after - ts[i + 1]!,
    );
    const reach = nearby * step;
    // All within the range, where the turns are known.
    const middle = Math.max(
      Math.min((ts[i]! + ts[i + 1]!) / 2, ts[count]! - reach),
      ts[0]! + reach,
    );
    return countBetween(turns, middle - reach, middle + reach) >= mostTurns;
  });

  /**
   * How a pole in part of a step runs off, found by following where the bounds
   * are infinite.
   */
  const poleIn = (from: number, to: number, usual: number): number[] => {
    let [low, high] = [from, to];
    for (let i = 0; i < 40; i++) {
      const middle = (low + high) / 2;
      if (middle <= low || middle >= high) break;
      const { low: least, high: most } = range!(low, middle);
      if (Number.isFinite(least) && Number.isFinite(most)) low = middle;
      else high = middle;
    }
    return [f(low), f(high)].filter(
      (value) => Math.abs(value) > 1e4 * Math.max(1, usual),
    );
  };

  const known = new Map<number, BandPoint | undefined>();
  /** The curve's lowest and highest values in a step, if it fills between. */
  const extremes = (i: number): BandPoint | undefined => {
    if (i >= 0 && i < count && !known.has(i)) known.set(i, extremesIn(i));
    return known.get(i);
  };
  const extremesIn = (i: number): BandPoint | undefined => {
    const [from, to] = [ts[i]!, ts[i + 1]!];
    const found = depthAt
      .map((part) => f(from + part * (to - from)))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (found.length < 2) return undefined;
    let [low, high] = [found[0]!, found.at(-1)!];
    const height = high - low;
    const sizes = found.map(Math.abs).sort((a, b) => a - b);
    const usual = sizes[Math.floor(sizes.length / 2)]!;
    // The height half of it has, since near a pole there's no end to it.
    const usualHeight =
      found[Math.floor(0.75 * found.length)]! -
      found[Math.floor(0.25 * found.length)]!;
    const poles: number[] = [];
    // The bounds are exact if the samples nearly reach them.
    let [least, most] = [Infinity, -Infinity];
    if (range) {
      for (let k = 0; k < looks; k++) {
        const [start, end] = [k, k + 1].map(
          (n) => from + (n / looks) * (to - from),
        ) as [number, number];
        const part = range(start, end);
        if (
          poles.length < 2 &&
          !(Number.isFinite(part.low) && Number.isFinite(part.high))
        ) {
          poles.push(...poleIn(start, end, usual));
        }
        least = Math.min(least, part.low);
        most = Math.max(most, part.high);
      }
    }
    // A value that goes past any other by far is on the way to a pole.
    const isEndless = (end: number, reached: number) =>
      !Number.isFinite(end) &&
      (Math.abs(reached) > 8 * usual ||
        poles.some((value) => Math.sign(value) === Math.sign(end)));
    if (isEndless(least, low)) low = -Infinity;
    else if (low - least <= 0.01 * usualHeight) low = least;
    if (isEndless(most, high)) high = Infinity;
    else if (most - high <= 0.01 * usualHeight) high = most;
    if (Number.isFinite(low) && Number.isFinite(high)) {
      // A function that only jumps, as a sign does, has nothing between.
      const gap = found.reduce(
        (largest, value, k) =>
          k > 0 ? Math.max(largest, value - found[k - 1]!) : largest,
        0,
      );
      if (gap > 0.4 * height) return undefined;
    }
    return { t: (from + to) / 2, low, high };
  };

  const places = new Map<number, BandPoint>();
  for (let i = 0; i < count; i++) {
    const found = isDense[i] ? extremes(i) : undefined;
    if (found) places.set(i, found);
  }
  // Where the values are too large to work out, as those of cos(2^x) are for
  // x over 1024, a band that has met its bounds so far goes on to meet them.
  if (range && isAll) {
    const goOn = (i: number, before: number) => {
      const last = places.get(before);
      if (!last || places.has(i) || Number.isFinite(values[i]!)) return;
      const [here, there] = [i, before].map((k) => range(ts[k]!, ts[k + 1]!));
      if (!here!.whole || !Number.isFinite(here!.high - here!.low)) return;
      if (there!.low !== last.low || there!.high !== last.high) return;
      const { low, high } = here!;
      places.set(i, { t: (ts[i]! + ts[i + 1]!) / 2, low, high });
    };
    for (let i = 1; i < count; i++) goOn(i, i - 1);
    for (let i = count - 2; i >= 0; i--) goOn(i, i + 1);
  }

  const bands: BandPoint[][] = [];
  const cells = [...places.keys()].sort((a, b) => a - b);
  // Where the curve only just is dense, one step can miss its turns, so each
  // place takes in the steps beside it, which a line drawn there covers.
  const widened = (i: number): BandPoint => {
    const near = Array.from(
      { length: 2 * widening + 1 },
      (_, k) =>
        places.get(i - widening + k) ?? extremes(i - widening + k) ?? [],
    ).flat();
    return {
      t: places.get(i)!.t,
      low: Math.min(...near.map(({ low }) => low)),
      high: Math.max(...near.map(({ high }) => high)),
    };
  };
  for (let k = 0; k < cells.length;) {
    let end = k;
    while (end + 1 < cells.length && cells[end + 1]! - cells[end]! <= 3) end++;
    const [first, last] = [cells[k]!, cells[end]!];
    const [from, to] = [ts[first]!, ts[last + 1]!];
    if (
      countBetween(turns, from, to) >= fewest ||
      !Number.isFinite(values[first]! + values[last + 1]!)
    ) {
      bands.push([
        { ...widened(first), t: from },
        ...cells.slice(k, end + 1).map(widened),
        { ...widened(last), t: to },
      ]);
    }
    k = end + 1;
  }
  // Outside the bands, look closer where the curve turns every few steps.
  const between: number[] = [];
  for (const [i, points] of looked) {
    if (bands.some((b) => b[0]!.t <= ts[i]! && ts[i]! < b.at(-1)!.t)) continue;
    if (countBetween(turns, cell(i - 16)[0], cell(i + 17)[1]) >= 2) {
      for (const { t } of points) between.push(t);
    }
  }
  return { bands, between };
}

/** The number of the first of sorted `places` from `at` on, or past it. */
function firstFrom(places: readonly number[], at: number, past: boolean) {
  let [low, high] = [0, places.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    const place = places[middle]!;
    if (past ? place <= at : place < at) low = middle + 1;
    else high = middle;
  }
  return low;
}
