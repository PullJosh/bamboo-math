// Where a function of two or three variables goes up and down too fast for a
// grid to follow, and how far. A mesh through the grid's samples would be a
// pattern that's only from where they land there, so the space the function's
// waves fill is drawn instead, by its smooth outsides.

/** Fast waves on a grid, from {@link findWaves}. */
export interface Waves {
  /** Whether each cell has them, by the number of its first grid point. */
  readonly cells: Uint8Array;
  /**
   * The lowest and highest the function goes around each grid point, or NaN
   * where no cell around it has fast waves. ±∞ is for waves with poles.
   */
  readonly low: Float64Array;
  readonly high: Float64Array;
}

/** This many turns in this many edges of the grid in a row are too fast. */
const mostTurns = 5;
const inEdges = 8;

/**
 * How many places are looked at in two cells' width across a cell, and how
 * many turns in them are too many.
 */
const looks = 10;
const mostTurnsAcross = 3;

/** An irregular number from 0 to 1, always the same for `n`. */
function irregular(n: number): number {
  let t = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 12), 0x297a2d39);
  return ((t ^ (t >>> 15)) >>> 0) / 2 ** 32;
}

/** Whether going from `a` to `b` is a real change, and which way, or 0. */
const wayFrom = (a: number, b: number) =>
  Math.abs(b - a) > 1e-12 * Math.abs(b) + 1e-14 ? Math.sign(b - a) : 0;

/** Solves a small symmetric system in place, given as rows with their sums. */
function solve(rows: Float64Array, n: number): void {
  const width = n + 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const by = rows[j * width + i]! / rows[i * width + i]!;
      for (let k = i; k < width; k++) {
        rows[j * width + k]! -= by * rows[i * width + k]!;
      }
    }
  }
  for (let i = 0; i < n; i++) rows[i * width + n]! /= rows[i * width + i]!;
}

/**
 * Finds where `f` has waves too fast for the grid at `lines`, where it has
 * `values`, or nothing if it has none. With `nearZero`, only those that
 * come to 0 or near it are looked for.
 */
export function findWaves(
  f: (at: readonly number[]) => number,
  lines: readonly (readonly number[])[],
  values: Float64Array,
  nearZero = false,
): Waves | undefined {
  const axes = lines.length;
  const sizes = lines.map((line) => line.length);
  const strides = sizes.map((_, axis) =>
    sizes.slice(axis + 1).reduce((all, size) => all * size, 1),
  );
  const count = values.length;
  const at = lines.map(() => 0);
  const cell = lines.map(() => 0);
  /** Puts the numbers of the cell or grid point `g` along each axis in `cell`. */
  const find = (g: number) => {
    for (let axis = 0; axis < axes; axis++) {
      cell[axis] = Math.floor(g / strides[axis]!) % sizes[axis]!;
    }
  };
  /** Whether `cell` is a cell, and not only a grid point at the end. */
  const isCell = () => {
    for (let axis = 0; axis < axes; axis++) {
      if (cell[axis]! + 1 >= sizes[axis]!) return false;
    }
    return true;
  };
  /** A place part of the way across `cell` along an axis. */
  const across = (axis: number, t: number) => {
    const [from, to] = [
      lines[axis]![cell[axis]!]!,
      lines[axis]![cell[axis]! + 1]!,
    ];
    return from + t * (to - from);
  };
  /** The steps to the cells beside one and itself, with those along each axis. */
  const besides = Array.from({ length: 3 ** axes }, (_, n) =>
    lines.map((_line, axis) => (Math.floor(n / 3 ** axis) % 3) - 1),
  );
  /** Calls `each` with the cells beside `cell`, and itself. */
  const beside = (each: (g: number) => void) => {
    for (const by of besides) {
      let g = 0;
      for (let axis = 0; axis < axes; axis++) {
        const i = cell[axis]! + by[axis]! * block;
        if (i < 0 || i + 1 >= sizes[axis]!) {
          g = -1;
          break;
        }
        g += i * strides[axis]!;
      }
      if (g >= 0) each(g);
    }
  };

  // Lines of the grid along which it turns back every edge or two.
  const marks = new Uint8Array(count);
  const isMarked = strides.map(() => new Uint8Array(count));
  for (const [axis, by] of strides.entries()) {
    const marked = isMarked[axis]!;
    const size = sizes[axis]!;
    const turns: number[] = [];
    for (let start = 0; start < count; start++) {
      if (Math.floor(start / by) % size !== 0) continue;
      turns.length = 0;
      let going = 0;
      for (let k = 0; k + 1 < size; k++) {
        const way = wayFrom(
          values[start + k * by]!,
          values[start + (k + 1) * by]!,
        );
        if (!way) continue;
        if (going && way !== going) turns.push(k);
        going = way;
      }
      for (let n = mostTurns - 1; n < turns.length; n++) {
        const from = turns[n - mostTurns + 1]!;
        if (turns[n]! - from >= inEdges) continue;
        for (let k = from; k <= turns[n]!; k++) marked[start + k * by] = 1;
      }
    }
  }

  // In space, cells are looked at in blocks of two each way, or there would be
  // too many.
  const block = nearZero ? 2 : 1;
  /** The first cell of the block that `cell` is in. */
  const blockOf = () => {
    let g = 0;
    for (let axis = 0; axis < axes; axis++) {
      g += (cell[axis]! - (cell[axis]! % block)) * strides[axis]!;
    }
    return g;
  };
  const wild = new Uint8Array(count);
  /** Those to look across, by the first cell of each block. */
  const queue: number[] = [];
  const isQueued = new Uint8Array(count);
  const add = (g: number) => {
    if (isQueued[g]) return;
    isQueued[g] = 1;
    queue.push(g);
  };
  const corners = Array.from({ length: 2 ** axes }, (_, c) =>
    strides.reduce((sum, by, axis) => sum + ((c >> axis) & 1) * by, 0),
  );
  for (let g = 0; g < count; g++) {
    find(g);
    if (!isCell()) continue;
    let [low, high] = [Infinity, -Infinity];
    let all = true;
    for (const by of corners) {
      const value = values[g + by]!;
      if (!Number.isFinite(value)) all = false;
      if (value < low) low = value;
      if (value > high) high = value;
    }
    const spread = high - low;
    // One that's nowhere near 0 isn't of interest.
    const isFar = nearZero && (low > 2 * spread || high < -2 * spread);
    if (!isFar) {
      for (const marked of isMarked) {
        // The edges of the cell along this axis.
        let edges = 0;
        for (const by of corners) edges += marked[g + by] ?? 0;
        if (edges >= 2 ** axes / 2 + 1) marks[g] = 1;
      }
      if (marks[g]) marks[blockOf()] = wild[blockOf()] = 1;
    }
    if (cell.some((i) => i % 2 !== 0)) continue;
    // Waves in time with the grid seem calm on it. So it's also looked at
    // inside every other cell, for whether it's what the corners say.
    if (all) {
      const parts = lines.map(
        (_, axis) => 0.2 + 0.6 * irregular(axes * g + axis),
      );
      let expected = 0;
      for (const [c, by] of corners.entries()) {
        let weight = 1;
        for (let axis = 0; axis < axes; axis++) {
          weight *= (c >> axis) & 1 ? parts[axis]! : 1 - parts[axis]!;
        }
        expected += weight * values[g + by]!;
      }
      for (let axis = 0; axis < axes; axis++) {
        at[axis] = across(axis, parts[axis]!);
      }
      const off = Math.abs(f(at) - expected);
      const least = Math.min(Math.abs(low), Math.abs(high));
      if (off <= 0.25 * spread || off <= 1e-12 * least + 1e-14) continue;
      if (nearZero && low * high > 0 && least > 4 * off) continue;
    } else if (spread === -Infinity) continue;
    beside(add);
  }

  // How far it goes in each block looked at.
  const least = new Float64Array(count).fill(NaN);
  const greatest = new Float64Array(count).fill(NaN);
  /** How many places across a block `f` turns at, along any axis. */
  let [lowest, highest] = [0, 0];
  const turnsAcross = (g: number): number => {
    [lowest, highest] = [Infinity, -Infinity];
    let most = 0;
    for (let axis = 0; axis < axes; axis++) {
      const seed = (g * axes + axis) * (looks + axes) + 977;
      for (let other = 0; other < axes; other++) {
        at[other] = across(other, block * irregular(seed + looks + other));
      }
      let [turns, going, before] = [0, 0, NaN];
      for (let k = 0; k < looks; k++) {
        const t = (2 * (k + irregular(seed + k))) / looks;
        at[axis] = across(axis, block === 1 ? t - 0.5 : t);
        const value = f(at);
        if (!Number.isFinite(value)) {
          // Stopping is as good as turning.
          if (!Number.isNaN(before)) turns++;
          [going, before] = [0, NaN];
          continue;
        }
        if (value < lowest) lowest = value;
        if (value > highest) highest = value;
        const way = wayFrom(before, value);
        before = value;
        if (!way) continue;
        if (going && way !== going) turns++;
        going = way;
      }
      most = Math.max(most, turns);
    }
    return most;
  };
  // From those found on to the cells around them, as far as it goes.
  for (let g = 0; g < count; g++) if (wild[g]) add(g);
  for (const g of queue) {
    find(g);
    const isFast = turnsAcross(g) >= mostTurnsAcross;
    if (!isFast && !marks[g]) continue;
    wild[g] = 1;
    [least[g], greatest[g]] = [lowest, highest];
    const past = (highest - lowest) / 2;
    if (nearZero && (lowest > past || highest < -past)) continue;
    if (isFast) beside(add);
  }

  // One that only seems calm goes with those around it, and so does one that
  // only seems not to be.
  const cells = new Uint8Array(count);
  /** Whether it goes well past 0 both ways, all around a cell. */
  const isDeep = new Uint8Array(count);
  let found = 0;
  const inBlock = Array.from({ length: block ** axes }, (_, c) =>
    lines.map((_line, axis) => (c >> axis) & 1),
  );
  for (const g of queue) {
    find(g);
    let [all, some, deep] = [0, 0, 0];
    beside((other) => {
      all++;
      some += wild[other]!;
      const [low, high] = [least[other]!, greatest[other]!];
      if (Math.min(-low, high) > 0.15 * (high - low)) deep++;
    });
    if (wild[g] ? 3 * some < all : 2 * some <= all) continue;
    for (const by of inBlock) {
      let own = g;
      for (let axis = 0; axis < axes; axis++) {
        if (cell[axis]! + by[axis]! + 1 >= sizes[axis]!) own = -1;
        if (own >= 0) own += by[axis]! * strides[axis]!;
      }
      if (own < 0) continue;
      cells[own] = 1;
      if (nearZero && deep === all) isDeep[own] = 1;
      found++;
    }
  }
  if (found === 0) return undefined;

  // Values at irregular places in each cell, so none are in time with it.
  const each = axes === 2 ? 12 : 5;
  // How many cells to each side of a grid point its lowest and highest are of.
  const around = axes === 2 ? 2 : 1;
  const samplesOf = new Int32Array(count).fill(-1);
  const samples: number[] = [];
  const placeIn = (g: number, k: number, axis: number) =>
    irregular((g * each + k) * axes + axis + 31337);
  for (let g = 0; g < count; g++) {
    if (!cells[g] || isDeep[g]) continue;
    find(g);
    samplesOf[g] = samples.length;
    for (let k = 0; k < each; k++) {
      for (let axis = 0; axis < axes; axis++) {
        at[axis] = across(axis, placeIn(g, k, axis));
      }
      samples.push(f(at));
    }
  }

  const low = new Float64Array(count).fill(NaN);
  const high = new Float64Array(count).fill(NaN);
  const wide = 2 * around;
  const near = Array.from({ length: wide ** axes }, (_, n) =>
    lines.map((_line, axis) => (Math.floor(n / wide ** axis) % wide) - around),
  );
  const most = near.length * each;
  const seenAt = new Float64Array(most * axes);
  const seen = new Float64Array(most);
  const rows = new Float64Array((axes + 1) * (axes + 2));
  const width = axes + 2;
  /** Gathers the samples around a grid point, and gives how many there are. */
  const gather = (g: number): number => {
    find(g);
    let n = 0;
    for (const by of near) {
      let other = 0;
      for (let axis = 0; axis < axes; axis++) {
        const i = cell[axis]! + by[axis]!;
        if (i < 0 || i + 1 >= sizes[axis]!) other = -1;
        if (other >= 0) other += i * strides[axis]!;
      }
      const own = other < 0 ? -1 : samplesOf[other]!;
      if (own < 0) continue;
      for (let k = 0; k < each; k++) {
        const value = samples[own + k]!;
        if (!Number.isFinite(value)) continue;
        // In cells, as if they were all as wide.
        for (let axis = 0; axis < axes; axis++) {
          seenAt[n * axes + axis] = by[axis]! + placeIn(other, k, axis);
        }
        seen[n++] = value;
      }
    }
    return n;
  };
  const measured: number[] = [];
  for (let g = 0; g < count; g++) {
    if (corners.some((by) => cells[g - by] === 1)) measured.push(g);
  }
  /** Evens out each value with those to both sides, along each axis. */
  const evenOut = (of: Float64Array, toEnds = false) => {
    for (const [axis, by] of strides.entries()) {
      const before = of.slice();
      for (const g of measured) {
        const i = Math.floor(g / by) % sizes[axis]!;
        const isEnd = i === 0 || i + 1 === sizes[axis];
        if (isEnd && !toEnds) continue;
        const own = before[g]!;
        const back = i === 0 ? own : before[g - by]!;
        const ahead = i + 1 === sizes[axis] ? own : before[g + by]!;
        const sum = back + 2 * own + ahead;
        if (Number.isFinite(sum)) of[g] = sum / 4;
      }
    }
  };

  // How steep the middle of the waves is around each grid point, along each
  // axis: that of the plane nearest to them all.
  const slopes = lines.map(() => new Float64Array(count).fill(NaN));
  for (const g of measured) {
    const n = gather(g);
    if (n < 6 * axes) continue;
    rows.fill(0);
    for (let s = 0; s < n; s++) {
      for (let i = 0; i <= axes; i++) {
        const a = i === axes ? 1 : seenAt[s * axes + i]!;
        for (let j = 0; j <= axes; j++) {
          rows[i * width + j]! += a * (j === axes ? 1 : seenAt[s * axes + j]!);
        }
        rows[i * width + axes + 1]! += a * seen[s]!;
      }
    }
    for (let i = 0; i < axes; i++) rows[i * width + i]! += 0.01 * n;
    solve(rows, axes + 1);
    for (const [axis, slope] of slopes.entries()) {
      slope[g] = rows[axis * width + axes + 1]!;
    }
  }
  // The irregular places give it a slope by chance, which evens out.
  for (const slope of slopes) for (let k = 0; k < 4; k++) evenOut(slope, true);

  for (const g of measured) {
    const n = gather(g);
    if (n === 0) {
      // It's all well past 0 both ways here.
      find(g);
      for (let axis = 0; axis < axes; axis++) {
        cell[axis] = Math.min(cell[axis]!, sizes[axis]! - 2);
      }
      const own = blockOf();
      [low[g], high[g]] = [least[own]!, greatest[own]!];
      continue;
    }
    let [lowestSeen, highestSeen] = [Infinity, -Infinity];
    let [bottom, top] = [Infinity, -Infinity];
    for (let s = 0; s < n; s++) {
      let value = seen[s]!;
      for (let axis = 0; axis < axes; axis++) {
        value -= (slopes[axis]![g]! || 0) * seenAt[s * axes + axis]!;
      }
      bottom = Math.min(bottom, seen[s]!);
      top = Math.max(top, seen[s]!);
      seen[s] = value;
      if (value < lowestSeen) lowestSeen = value;
      if (value > highestSeen) highestSeen = value;
    }
    if (!nearZero && n > most / 4) {
      // Far past the usual, it's from near a pole.
      const sorted = seen.slice(0, n).sort();
      const middle = sorted[n >> 1]!;
      const usual = sorted[Math.floor(0.75 * n)]! - sorted[n >> 2]!;
      if (highestSeen - middle > 12 * usual) highestSeen = Infinity;
      if (middle - lowestSeen > 12 * usual) lowestSeen = -Infinity;
    }
    // However steep it seems, it goes no farther here than it's seen to.
    low[g] =
      lowestSeen === -Infinity ? lowestSeen : Math.max(lowestSeen, bottom);
    high[g] =
      highestSeen === Infinity ? highestSeen : Math.min(highestSeen, top);
  }

  // Which samples come nearest the ends is a matter of chance too.
  evenOut(low);
  evenOut(high);
  return { cells, low, high };
}

/** The number of the last of `line` that's not past `t`, short of its end. */
function cellOf(line: readonly number[], t: number): number {
  let [from, to] = [0, line.length - 1];
  while (to - from > 1) {
    const middle = (from + to) >> 1;
    if (line[middle]! <= t) from = middle;
    else to = middle;
  }
  return from;
}

/** Finds the cell of the grid at `lines` a place is in, by its first point. */
export function cellAt(
  lines: readonly (readonly number[])[],
  at: readonly number[],
): number {
  return lines.reduce(
    (g, line, axis) => g * line.length + cellOf(line, at[axis]!),
    0,
  );
}

/** A function through `values` at the points of the grid at `lines`. */
export function through(
  lines: readonly (readonly number[])[],
  values: ArrayLike<number>,
): (at: readonly number[]) => number {
  const axes = lines.length;
  const strides = lines.map((_, axis) =>
    lines.slice(axis + 1).reduce((all, line) => all * line.length, 1),
  );
  const parts = lines.map(() => 0);
  return (at) => {
    let g = 0;
    for (let axis = 0; axis < axes; axis++) {
      const line = lines[axis]!;
      const i = cellOf(line, at[axis]!);
      g += i * strides[axis]!;
      parts[axis] = (at[axis]! - line[i]!) / (line[i + 1]! - line[i]!);
    }
    let sum = 0;
    for (let c = 0; c < 2 ** axes; c++) {
      let weight = 1;
      let corner = g;
      for (let axis = 0; axis < axes; axis++) {
        const isFar = (c >> axis) & 1;
        weight *= isFar ? parts[axis]! : 1 - parts[axis]!;
        if (isFar) corner += strides[axis]!;
      }
      // One with no value doesn't matter to a place that's not toward it.
      if (weight !== 0) sum += weight * values[corner]!;
    }
    return sum;
  };
}
