import { crowdedCells, type Area } from "./crowded.js";
import { signChange } from "./surface.js";

// Tracing where a function of two variables is 0, for an equation that can't
// be solved for either. The plane is cut into triangles, and the curve
// crosses a triangle between the places it crosses the triangle's edges. It
// crosses an edge where the function changes sign, or where it only comes
// down to 0 and goes back up, as `(x² + y³ + y)²` does.

type Place = readonly [number, number];

/** Where a function is 0, from {@link traceZeros}. */
export interface Traced {
  /** Its unbroken lines. One that closes ends where it starts. */
  readonly lines: readonly (readonly Place[])[];
  /** Points that stand apart, as all there is of `x² + y² + x⁴ + y⁴ = 0`. */
  readonly points: readonly Place[];
  /** The places it's too crowded to trace, which its lines leave out. */
  readonly areas: readonly Area[];
}

/** The ways between neighbors on the grid that are edges of triangles. */
const ways = [
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

const around = [-1, 0, 1].flatMap((i) =>
  [-1, 0, 1].filter((j) => i !== 0 || j !== 0).map((j) => [i, j] as const),
);

/** `lines` with one more at each end, as far again. */
const padded = (lines: readonly number[]) => [
  2 * lines[0]! - lines[1]!,
  ...lines,
  2 * lines.at(-1)! - lines.at(-2)!,
];

/**
 * Where `along`, over 0 at 0 and under it at 1, is 0, or nothing if it only
 * jumps past 0 or has a pole there: near a real 0 the values are too.
 */
export function zeroOf(along: (t: number) => number): number | undefined {
  const [before, after] = signChange(along, 1e-13);
  const least = Math.min(Math.abs(along(before)), Math.abs(along(after)));
  const most = Math.max(Math.abs(along(0)), Math.abs(along(1)));
  return least <= 1e-2 * most ? before : undefined;
}

/** How many times a cell can be cut into smaller ones, and into how many. */
const deepest = 2;
const parts = 4;

/** The most cells cut up. With more, the curve is too dense to see anyway. */
const mostThin = 12000;

/** Traces where `f` is 0, on the grid at `us` and `vs`. */
export function traceZeros(
  f: (u: number, v: number) => number,
  us: readonly number[],
  vs: readonly number[],
): Traced {
  const { segments, points, areas } = traceGrid(f, us, vs, 0);
  // The same place found from two cells is a rounding error apart at most.
  const [cellU, cellV] = [
    (us.at(-1)! - us[0]!) / (us.length - 1),
    (vs.at(-1)! - vs[0]!) / (vs.length - 1),
  ];
  const numbers = new Map<string, number>();
  const places: Place[] = [];
  const numberOf = (place: Place) => {
    const [u, v] = [
      Math.round(((place[0] - us[0]!) / cellU) * 1e7),
      Math.round(((place[1] - vs[0]!) / cellV) * 1e7),
    ];
    const key = `${u} ${v}`;
    let number = numbers.get(key);
    if (number === undefined) {
      number = places.push(place) - 1;
      numbers.set(key, number);
    }
    return number;
  };
  const joins = segments
    .map(([p, q]) => [numberOf(p), numberOf(q)] as const)
    .filter(([p, q]) => p !== q);
  // One beside a line is the tip of it, from a cell the line only just enters.
  const cellOf = ([u, v]: Place) =>
    [Math.floor((u - us[0]!) / cellU), Math.floor((v - vs[0]!) / cellV)] as [
      number,
      number,
    ];
  const onLines = new Set(places.map((place) => cellOf(place).join()));
  const isAlone = (place: Place) => {
    const [i, j] = cellOf(place);
    return ![[0, 0] as const, ...around].some(([di, dj]) =>
      onLines.has(`${i + di},${j + dj}`),
    );
  };
  return {
    lines: joined(joins).map((line) => line.map((p) => places[p]!)),
    points: points.filter(isAlone),
    areas,
  };
}

/** Traces where `f` is 0 on a grid, as segments not yet joined. */
function traceGrid(
  f: (u: number, v: number) => number,
  us: readonly number[],
  vs: readonly number[],
  depth: number,
): {
  segments: (readonly [Place, Place])[];
  points: Place[];
  areas: readonly Area[];
} {
  // A touch is found from the samples to either side of it, so the grid goes
  // one past the rectangle.
  const [gridU, gridV] = [padded(us), padded(vs)];
  const [nu, nv] = [gridU.length, gridV.length];
  const [wideU, wideV] = [
    (us.at(-1)! - us[0]!) / (us.length - 1),
    (vs.at(-1)! - vs[0]!) / (vs.length - 1),
  ];

  const values = new Float64Array(nu * nv);
  /** Which side of 0 each value is on, or 0 for one that's missing. */
  const signs = new Int8Array(nu * nv);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const [u, v] = [gridU[i]!, gridV[j]!];
      let value = f(u, v);
      // A hole on the grid is filled from beside it.
      if (!Number.isFinite(value)) {
        value = f(u + 3.1e-7 * wideU, v + 4.3e-7 * wideV);
      }
      // Right on the curve, a point beside it says which side this is, so
      // that the curve crosses to the next.
      const beside =
        value === 0 ? f(u + 1.3e-3 * wideU, v + 1.7e-3 * wideV) : value;
      const g = i * nv + j;
      values[g] = value;
      signs[g] = !Number.isFinite(value) ? 0 : beside > 0 ? 1 : -1;
    }
  }

  const crowded =
    depth === 0 ? crowdedCells(f, gridU, gridV, values, 1) : undefined;
  /** Whether the cells to both sides of an edge are too crowded to trace. */
  const isLeftOut = (g: number, w: number) => {
    if (!crowded?.cells[g]) return false;
    return w === 2 || crowded.cells[g - (w === 0 ? 1 : nv)] !== 0;
  };
  /** Whether any cell around a grid point is. */
  const isBeside = (g: number) =>
    crowded !== undefined &&
    [0, 1, nv, nv + 1].some((by) => crowded.cells[g - by]);

  // The places found. Those on the grid have its numbers, and the rest follow.
  const added: Place[] = [];
  const placeOf = (p: number): Place =>
    p < nu * nv
      ? [gridU[Math.floor(p / nv)]!, gridV[p % nv]!]
      : added[p - nu * nv]!;
  const add = (u: number, v: number) => nu * nv + added.push([u, v]) - 1;

  /** The place on each edge, by the grid point it starts from and its way. */
  const crossings = ways.map(() => new Int32Array(nu * nv).fill(-1));
  const touches = ways.map(() => new Int32Array(nu * nv).fill(-1));
  /**
   * The grid points beside two crossings too close together to tell apart,
   * whose cells are cut into smaller ones.
   */
  const thin = new Set<number>();
  /** The grid points beside a touch. */
  const touched = new Uint8Array(nu * nv);

  /** Where the sign changes from `p` to `q`, unless it's at a jump or pole. */
  const crossing = (p: number, q: number): number => {
    if (values[p] === 0) return p;
    if (values[q] === 0) return q;
    const [from, to] = signs[p]! > 0 ? [p, q] : [q, p];
    const [[u, v], [toU, toV]] = [placeOf(from), placeOf(to)];
    const along = (t: number) =>
      t === 0
        ? values[from]!
        : t === 1
          ? values[to]!
          : f(u + t * (toU - u), v + t * (toV - v));
    const t = zeroOf(along);
    return t === undefined ? -1 : add(u + t * (toU - u), v + t * (toV - v));
  };

  /**
   * Where the curve crosses between `p`, which has a value, and `q`, which has
   * none, on the way to where the values stop, as `ln y = 1/x` does near y = 0.
   */
  const crossingBeforeEnd = (p: number, q: number): number => {
    const [[u, v], [toU, toV]] = [placeOf(p), placeOf(q)];
    const sign = signs[p]!;
    const along = (t: number) =>
      sign * (t === 0 ? values[p]! : f(u + t * (toU - u), v + t * (toV - v)));
    let [last, none] = [0, 1];
    for (let i = 0; i < 50; i++) {
      const t = (last + none) / 2;
      if (Number.isFinite(along(t))) last = t;
      else none = t;
      if (along(last) < 0) break;
    }
    if (last === 0 || !(along(last) < 0)) return -1;
    const zero = zeroOf((t) => along(t * last));
    if (zero === undefined) return -1;
    return add(u + zero * last * (toU - u), v + zero * last * (toV - v));
  };

  /**
   * How far from `g`, on the way to `b` (1) or back to `a` (−1), the function
   * comes to 0 without changing sign between them, if it does.
   */
  const touchBetween = (a: number, g: number, b: number) => {
    const sign = signs[g]!;
    if (sign === 0 || signs[a] !== sign || signs[b] !== sign) return undefined;
    const [atA, here, atB] = [a, g, b].map((p) => Math.abs(values[p]!)) as [
      number,
      number,
      number,
    ];
    if (here > atA || here > atB) return undefined;
    if (here === 0) return atA === 0 || atB === 0 ? undefined : 0;
    const rise = Math.max(atA, atB) - here;
    // Most dips stop well above 0, as a parabola through the three shows.
    const [slope, bend] = [(atB - atA) / 2, (atA + atB) / 2 - here];
    if (!(here - slope ** 2 / (4 * bend) <= 0.5 * rise)) return undefined;
    const [u, v] = placeOf(g);
    const [toU, toV] = placeOf(b);
    const height = (t: number) => {
      const value = sign * f(u + t * (toU - u), v + t * (toV - v));
      return Number.isNaN(value) ? Infinity : value;
    };
    const ratio = (Math.sqrt(5) - 1) / 2;
    let [low, high] = [-1, 1];
    let [p, q] = [high - 2 * ratio, low + 2 * ratio];
    let [atP, atQ] = [height(p), height(q)];
    for (let i = 0; i < 45 && Math.min(atP, atQ) > 0; i++) {
      if (atP < atQ) {
        [high, q, atQ] = [q, p, atP];
        p = high - ratio * (high - low);
        atP = height(p);
      } else {
        [low, p, atP] = [p, q, atQ];
        q = low + ratio * (high - low);
        atQ = height(q);
      }
    }
    const [t, reached] = atP < atQ ? [p, atP] : [q, atQ];
    if (reached < 0) {
      // It crosses 0 and comes back, closer together than the samples.
      const zero = zeroOf((k) => (k === 0 ? here : height(k * t)));
      if (zero === undefined) return undefined;
      thin.add(g);
      return zero * t;
    }
    return reached <= 1e-6 * rise ? t : undefined;
  };

  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const g = i * nv + j;
      for (const [w, [di, dj]] of ways.entries()) {
        if (i + di >= nu || j + dj >= nv) continue;
        const by = di * nv + dj;
        if (isLeftOut(g, w)) continue;
        if (signs[g]! * signs[g + by]! < 0) {
          crossings[w]![g] = crossing(g, g + by);
        } else if (signs[g] !== signs[g + by] && values[g] !== 0) {
          const [p, q] = signs[g] !== 0 ? [g, g + by] : [g + by, g];
          if (values[p] !== 0) crossings[w]![g] = crossingBeforeEnd(p, q);
        }
        if (i < di || j < dj || isBeside(g)) continue;
        const t = touchBetween(g - by, g, g + by);
        if (t === undefined) continue;
        touched[g] = touched[g - by] = touched[g + by] = 1;
        const [[u, v], [toU, toV]] = [placeOf(g), placeOf(g + by)];
        const onGrid = Math.abs(t) < 1e-6;
        const p = onGrid ? g : add(u + t * (toU - u), v + t * (toV - v));
        if (onGrid || t > 0) touches[w]![g] = p;
        if (onGrid || t < 0) touches[w]![g - by] = p;
      }
    }
  }

  const segments = new Map<string, readonly [number, number]>();
  const connect = (p: number, q: number) => {
    segments.set(p < q ? `${p} ${q}` : `${q} ${p}`, [p, q]);
  };
  const apart = ([p, q]: readonly [number, number]) => {
    const [[a, b], [c, d]] = [placeOf(p), placeOf(q)];
    return Math.hypot((a - c) / wideU, (b - d) / wideV);
  };
  /** Joins what's on a triangle's edges, each a grid point and a way. */
  const cross = (edges: readonly (readonly [number, number])[]) => {
    const on = (found: readonly Int32Array[]) => [
      ...new Set(edges.map(([g, w]) => found[w]![g]!).filter((p) => p >= 0)),
    ];
    const crossed = on(crossings);
    const places =
      crossed.length === 2
        ? crossed
        : [...new Set([...crossed, ...on(touches)])];
    if (places.length === 2) connect(places[0]!, places[1]!);
    if (places.length !== 3) return;
    const [a, b, c] = places as [number, number, number];
    // Two lines that meet here: joined through the place nearest the others.
    const pairs = [[a, b] as const, [b, c] as const, [a, c] as const];
    pairs.sort((one, other) => apart(one) - apart(other));
    for (const [p, q] of pairs.slice(0, 2)) connect(p, q);
  };
  /**
   * The point near `g` where the function comes down to 0, or past it, from
   * all around, and whether it goes past.
   */
  const lonePoint = (
    g: number,
  ): { place: Place; under: boolean } | undefined => {
    const sign = signs[g]!;
    if (sign === 0 || touched[g]) return undefined;
    const here = Math.abs(values[g]!);
    let most = 0;
    for (const [di, dj] of around) {
      const p = g + di * nv + dj;
      const value = Math.abs(values[p]!);
      if (signs[p] !== sign || value < here) return undefined;
      most = Math.max(most, value);
    }
    if (!(here < 0.7 * most)) return undefined;
    const start = placeOf(g);
    let [u, v] = start;
    let least = here;
    for (let h = 0.5, i = 0; h > 1e-9 && least > 0 && i < 500; i++) {
      const next = around
        .map(([di, dj]) => [u + di * h * wideU, v + dj * h * wideV] as const)
        .map((place) => ({ place, value: sign * f(...place) }))
        .filter(({ value }) => value < least)
        .sort((a, b) => a.value - b.value)[0];
      if (!next) {
        h /= 2;
        continue;
      }
      [u, v] = next.place;
      least = next.value;
      if (Math.abs(u - start[0]) > 1.5 * wideU) return undefined;
      if (Math.abs(v - start[1]) > 1.5 * wideV) return undefined;
    }
    if (least > 1e-9 * most) return undefined;
    if (least >= 0) return { place: [u, v], under: false };
    const [[fromU, fromV], toU, toV] = [start, u, v];
    const at = (t: number): Place => [
      fromU + t * (toU - fromU),
      fromV + t * (toV - fromV),
    ];
    const zero = zeroOf((t) => sign * f(...at(t)));
    return zero === undefined ? undefined : { place: at(zero), under: true };
  };
  const lone = new Map<number, Place>();
  for (let i = 1; i + 1 < nu; i++) {
    for (let j = 1; j + 1 < nv; j++) {
      const g = i * nv + j;
      const found = isBeside(g) ? undefined : lonePoint(g);
      if (!found) continue;
      // A loop smaller than a cell. The smallest there are look like a point.
      if (found.under) thin.add(g);
      if (!found.under || depth === deepest) lone.set(g, found.place);
    }
  }

  const cells = new Set<number>();
  const isTooDense = thin.size * 4 > mostThin;
  if (depth < deepest && !isTooDense) {
    for (const g of thin) {
      for (const by of [0, 1, nv, nv + 1]) cells.add(g - by);
    }
  }
  for (let i = 1; i + 2 < nu; i++) {
    for (let j = 1; j + 2 < nv; j++) {
      const g = i * nv + j;
      if (cells.has(g) || crowded?.cells[g]) continue;
      cross([
        [g, 0],
        [g + nv, 1],
        [g, 2],
      ]);
      cross([
        [g, 1],
        [g + 1, 0],
        [g, 2],
      ]);
    }
  }

  // A point right on a line of the grid is a touch there, with no others to
  // be joined to.
  const points: Place[] = [];
  const isKnown = ([a, b]: Place) =>
    points.some(([u, v]) => Math.abs(u - a) < wideU && Math.abs(v - b) < wideV);
  for (let i = 1; i + 1 < nu; i++) {
    for (let j = 1; j + 1 < nv; j++) {
      const g = i * nv + j;
      const touch = touches.map((each) => each[g]!).find((p) => p >= 0);
      const found = touch === undefined ? lone.get(g) : placeOf(touch);
      if (!found) continue;
      const [u, v] = found;
      const isIn =
        u >= us[0]! && u <= us.at(-1)! && v >= vs[0]! && v <= vs.at(-1)!;
      if (!isKnown(found) && isIn) points.push(found);
    }
  }

  const found = [...segments.values()].map(
    ([p, q]) => [placeOf(p), placeOf(q)] as const,
  );
  for (const g of cells) {
    if (crowded?.cells[g]) continue;
    const [i, j] = [Math.floor(g / nv), g % nv];
    if (i < 1 || j < 1 || i + 2 >= nu || j + 2 >= nv) continue;
    const cut = (from: number, to: number) =>
      Array.from({ length: parts + 1 }, (_, k) =>
        k === parts ? to : from + ((to - from) * k) / parts,
      );
    const inside = traceGrid(
      f,
      cut(gridU[i]!, gridU[i + 1]!),
      cut(gridV[j]!, gridV[j + 1]!),
      depth + 1,
    );
    for (const segment of inside.segments) found.push(segment);
    points.push(...inside.points.filter((p) => !isKnown(p)));
  }
  // Where lines are too close together to tell apart, what's left over between
  // them looks like points.
  return {
    segments: found,
    points: isTooDense ? [] : points,
    areas: crowded?.areas ?? [],
  };
}

/** Segments joined end to end into lines, each up to where others meet it. */
function joined(segments: readonly (readonly [number, number])[]): number[][] {
  const next = new Map<number, Set<number>>();
  for (const [p, q] of segments) {
    for (const [from, to] of [
      [p, q],
      [q, p],
    ] as const) {
      const all = next.get(from);
      if (all) all.add(to);
      else next.set(from, new Set([to]));
    }
  }
  const ends = new Set(
    [...next].filter(([, all]) => all.size !== 2).map(([p]) => p),
  );
  const lines: number[][] = [];
  const follow = (start: number) => {
    const all = next.get(start)!;
    while (all.size > 0) {
      const line = [start];
      let at = start;
      do {
        const [to] = next.get(at)!;
        if (to === undefined) break;
        next.get(at)!.delete(to);
        next.get(to)!.delete(at);
        line.push(to);
        at = to;
      } while (at !== start && !ends.has(at));
      lines.push(line);
    }
  };
  for (const p of ends) follow(p);
  for (const p of next.keys()) follow(p);
  return lines;
}
