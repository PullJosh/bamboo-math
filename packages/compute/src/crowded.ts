// Where a function of two variables is 0 so often that a grid can't follow it.
// Tracing it there draws a pattern that's only from where the grid is. So the
// cells are found where that happens, and which quarters of each one the
// curve goes through, to be filled.

type Place = readonly [number, number];

/** A rectangle, by the corners where both variables are least and greatest. */
export type Area = readonly [from: Place, to: Place];

/** What's found of a grid, from {@link crowdedCells}. */
export interface Crowded {
  /**
   * Whether each cell is crowded, by the number of its first grid point: 1 if
   * so, and 2 if even the values at its corners say nothing.
   */
  readonly cells: Uint8Array;
  /** The parts of those cells the function is 0 in. */
  readonly areas: readonly Area[];
}

/** This many changes of sign in this many edges in a row are crowded. */
const mostChanges = 4;
const inEdges = 8;

/** The rows beside a cell looked at, and how many of them are crowded. */
const besides = 2;
const mostRows = 3;

/**
 * How many places are looked at in two cells' width across a cell, and how
 * many turns in them are too many for a grid to follow.
 */
const looks = 10;
const mostTurns = 3;

/** Irregular numbers from 0 to 1, the same each time. */
function irregular() {
  let seed = 7;
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

/** How many times values turn back. */
function turnsOf(values: Float64Array): number {
  let turns = 0;
  let going = 0;
  for (let i = 1; i < values.length; i++) {
    const by = values[i]! - values[i - 1]!;
    // Rounding isn't turning.
    if (!(Math.abs(by) > 1e-12 * Math.abs(values[i]!) + 1e-14)) continue;
    const way = Math.sign(by);
    if (going && way !== going) turns++;
    going = way;
  }
  return turns;
}

/** The edges, of those listed in order, with enough others near them. */
function closeTogether(edges: readonly number[]): number[] {
  const last = mostChanges - 1;
  return edges.filter((_, n) => {
    for (let first = Math.max(n - last, 0); first <= n; first++) {
      const end = edges[first + last];
      if (end !== undefined && end - edges[first]! < inEdges) return true;
    }
    return false;
  });
}

/**
 * Finds the crowded cells of the grid at `us` and `vs`, where `f` has
 * `values`, or nothing if none are. A place counts only where `keeps` is true
 * of it. Areas leave out the `margin` cells around the edge.
 */
export function crowdedCells(
  f: (u: number, v: number) => number,
  us: readonly number[],
  vs: readonly number[],
  values: Float64Array,
  margin = 0,
  keeps: (u: number, v: number) => boolean = () => true,
): Crowded | undefined {
  const [nu, nv] = [us.length, vs.length];
  const next = irregular();
  /** Whether the function goes past 0 from one grid point to another. */
  const changes = (p: number, q: number) => {
    const [a, b] = [values[p]!, values[q]!];
    return (a > 0 && b <= 0) || (a <= 0 && b > 0) ? 1 : 0;
  };

  /** Whether the function is 0 between two places, not just at a pole. */
  const isZeroBetween = (p: Place, atP: number, q: Place, atQ: number) => {
    let [[a, b], [c, d]] = [p, q];
    let [here, there] = [atP, atQ];
    for (let k = 0; k < 8; k++) {
      const [u, v] = [(a + c) / 2, (b + d) / 2];
      const value = f(u, v);
      if (Number.isNaN(value)) return false;
      if (value > 0 === here > 0) [a, b, here] = [u, v, value];
      else [c, d, there] = [u, v, value];
    }
    const least = Math.min(Math.abs(here), Math.abs(there));
    return least <= 0.2 * Math.max(Math.abs(atP), Math.abs(atQ));
  };

  // Lines of the grid along which there's a 0 every edge or two.
  const along = [nv, 1].map((by) => {
    const marked = new Uint8Array(nu * nv);
    const [lines, edges] = by === 1 ? [nu, nv - 1] : [nv, nu - 1];
    const across = by === 1 ? nv : 1;
    for (let line = 0; line < lines; line++) {
      const start = line * across;
      const placeAt = (k: number): Place =>
        by === 1 ? [us[line]!, vs[k]!] : [us[k]!, vs[line]!];
      let found: number[] = [];
      for (let k = 0; k < edges; k++) {
        const g = start + k * by;
        if (changes(g, g + by)) found.push(k);
      }
      // Poles change it too, so the changes among many are looked at closer.
      found = closeTogether(found).filter((k) => {
        const [p, q] = [values[start + k * by]!, values[start + (k + 1) * by]!];
        return (
          p === 0 || q === 0 || isZeroBetween(placeAt(k), p, placeAt(k + 1), q)
        );
      });
      found = closeTogether(found);
      for (const [n, k] of found.entries()) {
        const before = found[n - 1] ?? -inEdges;
        const from = k - before < inEdges ? before : k;
        for (let m = from; m <= k; m++) marked[start + m * by] = 1;
      }
    }
    return marked;
  }) as [Uint8Array, Uint8Array];

  const crowded = new Uint8Array(nu * nv);
  let count = 0;
  for (let i = 0; i + 1 < nu; i++) {
    for (let j = 0; j + 1 < nv; j++) {
      const g = i * nv + j;
      let [rows, columns] = [0, 0];
      for (let d = -besides; d <= besides + 1; d++) {
        if (j + d >= 0 && j + d < nv) rows += along[0][g + d]!;
        if (i + d >= 0 && i + d < nu) columns += along[1][g + d * nv]!;
      }
      if (rows < mostRows && columns < mostRows) continue;
      crowded[g] = 1;
      count++;
    }
  }

  // A curve in time with the grid seems calm on it. So the function is also
  // looked at inside every other cell, at an irregular place, for whether it's
  // what the corners say, and if not, whether it could be 0.
  const suspect = new Uint8Array(nu * nv);
  for (let i = 0; i + 1 < nu; i += 2) {
    for (let j = 0; j + 1 < nv; j += 2) {
      const g = i * nv + j;
      const [s, t] = [0.2 + 0.6 * next(), 0.2 + 0.6 * next()];
      const [a, b] = [values[g]!, values[g + nv]!];
      const [c, d] = [values[g + 1]!, values[g + nv + 1]!];
      const here = f(
        us[i]! + s * (us[i + 1]! - us[i]!),
        vs[j]! + t * (vs[j + 1]! - vs[j]!),
      );
      const expected =
        (1 - t) * ((1 - s) * a + s * b) + t * ((1 - s) * c + s * d);
      const off = Math.abs(here - expected);
      const spread = Math.max(a, b, c, d) - Math.min(a, b, c, d);
      const least = Math.min(
        Math.abs(a),
        Math.abs(b),
        Math.abs(c),
        Math.abs(d),
      );
      if (!(off > 0.25 * spread) || !(least <= 4 * off)) continue;
      if (!(off > 1e-12 * least + 1e-14)) continue;
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          if (i + di < 0 || i + di + 1 >= nu) continue;
          if (j + dj < 0 || j + dj + 1 >= nv) continue;
          suspect[g + di * nv + dj] = 1;
          count++;
        }
      }
    }
  }
  if (count === 0) return undefined;

  // Where it goes back and forth within a cell, that's as wide as it goes.
  const wild = new Uint8Array(nu * nv);
  /** Its least and greatest value, the nearest to 0, and a usual size. */
  const seen = new Float64Array(4 * nu * nv);
  const looked = new Float64Array(looks);
  const sizes = new Float64Array(2 * looks);
  /** Looks across a cell both ways, and gives how many turns it has. */
  const look = (i: number, j: number): number => {
    const [u, v] = [us[i]!, vs[j]!];
    const [wideU, wideV] = [us[i + 1]! - u, vs[j + 1]! - v];
    let turns = 0;
    let [low, high] = [Infinity, -Infinity];
    for (const way of [0, 1]) {
      const other = next();
      for (let k = 0; k < looks; k++) {
        const t = (2 * (k + next())) / looks - 0.5;
        const value =
          way === 0
            ? f(u + t * wideU, v + other * wideV)
            : f(u + other * wideU, v + t * wideV);
        looked[k] = value;
        sizes[way * looks + k] = Math.abs(value);
        if (value < low) low = value;
        if (value > high) high = value;
      }
      turns = Math.max(turns, turnsOf(looked));
    }
    sizes.sort();
    seen.set([low, high, sizes[0]!, sizes[looks]!], 4 * (i * nv + j));
    return turns;
  };
  /** Whether most of a cell and those around it are marked. */
  const isMost = (marked: Uint8Array, i: number, j: number) => {
    let [found, all] = [0, 0];
    for (let a = Math.max(i - 1, 0); a <= Math.min(i + 1, nu - 2); a++) {
      for (let b = Math.max(j - 1, 0); b <= Math.min(j + 1, nv - 2); b++) {
        found += marked[a * nv + b]!;
        all++;
      }
    }
    return 2 * found > all;
  };
  // From those found on to the cells around them, as far as it goes.
  const queue: number[] = [];
  const isQueued = new Uint8Array(nu * nv);
  for (let g = 0; g < nu * nv; g++) {
    if (!crowded[g] && !suspect[g]) continue;
    isQueued[g] = 1;
    queue.push(g);
  }
  for (const g of queue) {
    const j = g % nv;
    const i = (g - j) / nv;
    if (look(i, j) < mostTurns) continue;
    wild[g] = 1;
    for (let a = Math.max(i - 1, 0); a <= Math.min(i + 1, nu - 2); a++) {
      for (let b = Math.max(j - 1, 0); b <= Math.min(j + 1, nv - 2); b++) {
        if (isQueued[a * nv + b]) continue;
        isQueued[a * nv + b] = 1;
        queue.push(a * nv + b);
      }
    }
  }
  count = 0;
  for (let g = 0; g < nu * nv; g++) {
    if (wild[g]) crowded[g] = 1;
    if (crowded[g]) count++;
  }
  if (count === 0) return undefined;

  // One that only seems calm goes with those around it.
  const missed: number[] = [];
  for (let i = 0; i + 1 < nu; i++) {
    for (let j = 0; j + 1 < nv; j++) {
      const g = i * nv + j;
      if (wild[g] || !isMost(wild, i, j)) continue;
      look(i, j);
      missed.push(g);
    }
  }
  for (const g of missed) wild[g] = crowded[g] = 1;

  // Whether each of those cells is 0 somewhere in it or beside it. Few samples
  // may come near 0 where it is, so those of the cells around count too.
  const isZero = new Uint8Array(nu * nv);
  for (let i = 0; i + 1 < nu; i++) {
    for (let j = 0; j + 1 < nv; j++) {
      const g = i * nv + j;
      if (!wild[g]) continue;
      let [low, high, least] = [Infinity, -Infinity, Infinity];
      for (let a = Math.max(i - 1, 0); a <= Math.min(i + 1, nu - 2); a++) {
        for (let b = Math.max(j - 1, 0); b <= Math.min(j + 1, nv - 2); b++) {
          const p = a * nv + b;
          if (!wild[p]) continue;
          low = Math.min(low, seen[4 * p]!);
          high = Math.max(high, seen[4 * p + 1]!);
          least = Math.min(least, seen[4 * p + 2]!);
        }
      }
      const usual = seen[4 * g + 3]!;
      // It can come up to 0 and turn back, which samples only come near.
      const short = 0.01 * Math.min(high - low, 4 * usual);
      // Its sign changes at a pole too, but without coming near 0.
      if (low <= short && high >= -short && least <= 0.1 * usual) isZero[g] = 1;
    }
  }
  /**
   * Whether a cell is 0 in it, since those beside it are in or beside them.
   * One of eight can be missed by the samples, where an edge would miss three.
   */
  const isFilled = (i: number, j: number) => {
    let [missing, all] = [0, 0];
    for (let a = Math.max(i - 1, 0); a <= Math.min(i + 1, nu - 2); a++) {
      for (let b = Math.max(j - 1, 0); b <= Math.min(j + 1, nv - 2); b++) {
        if (!wild[a * nv + b]) continue;
        all++;
        if (!isZero[a * nv + b]) missing++;
      }
    }
    return 8 * missing <= all;
  };

  /** Each quarter that's filled: twice as many each way as cells. */
  const [halfU, halfV] = [2 * (nu - 1), 2 * (nv - 1)];
  const filled = new Uint8Array(halfU * halfV);
  const at = (places: readonly number[], h: number) =>
    h % 2 === 0
      ? places[h / 2]!
      : (places[(h - 1) / 2]! + places[(h + 1) / 2]!) / 2;
  /** Values at the corners and middles of a cell's quarters. */
  const local = new Float64Array(9);
  for (let i = margin; i + 1 < nu - margin; i++) {
    for (let j = margin; j + 1 < nv - margin; j++) {
      const g = i * nv + j;
      if (!crowded[g]) continue;
      if (wild[g]) {
        if (!isFilled(i, j)) continue;
        for (const [a, b] of quarters) {
          filled[(2 * i + a) * halfV + 2 * j + b] = 1;
        }
        continue;
      }
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          local[3 * a + b] =
            a !== 1 && b !== 1
              ? values[g + (a / 2) * nv + b / 2]!
              : f(at(us, 2 * i + a), at(vs, 2 * j + b));
        }
      }
      for (const [a, b] of quarters) {
        const place = (k: number): Place => [
          at(us, 2 * i + a + (k >> 1)),
          at(vs, 2 * j + b + (k & 1)),
        ];
        const value = (k: number) => local[3 * (a + (k >> 1)) + b + (k & 1)]!;
        let [over, under] = [-1, -1];
        for (let k = 0; k < 4; k++) {
          if (value(k) > 0) over = k;
          else if (value(k) <= 0) under = k;
        }
        if (over < 0 || under < 0) continue;
        if (
          value(under) === 0 ||
          isZeroBetween(place(over), value(over), place(under), value(under))
        ) {
          filled[(2 * i + a) * halfV + 2 * j + b] = 1;
        }
      }
    }
  }

  // Joined into rectangles: runs along the second variable, and then those
  // that are the same in one row after another.
  const areas: Area[] = [];
  let open = new Map<
    string,
    readonly [since: number, from: number, to: number]
  >();
  for (let h = 0; h <= halfU; h++) {
    const still: typeof open = new Map();
    for (let k = 0; h < halfU && k < halfV; k++) {
      const isIn = (place: number) => {
        if (place >= halfV || !filled[h * halfV + place]) return false;
        return keeps(
          (at(us, h) + at(us, h + 1)) / 2,
          (at(vs, place) + at(vs, place + 1)) / 2,
        );
      };
      if (!isIn(k)) continue;
      const from = k;
      while (isIn(k + 1)) k++;
      const key = `${from} ${k + 1}`;
      still.set(key, open.get(key) ?? [h, from, k + 1]);
    }
    for (const [key, [since, from, to]] of open) {
      if (still.has(key)) continue;
      areas.push([
        [at(us, since), at(vs, from)],
        [at(us, h), at(vs, to)],
      ]);
    }
    open = still;
  }
  for (let g = 0; g < nu * nv; g++) if (wild[g]) crowded[g] = 2;
  return { cells: crowded, areas };
}

/** The quarters of a cell. */
const quarters = [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
] as const;
