// Integrating numerically: adaptive Gauss–Kronrod quadrature, which never
// evaluates the integrand at the ends of an interval, so an end may be a
// break, and a cache of cells for an integrand integrated again and again
// over overlapping intervals, as a graph of ∫₀ˣ does.

/** The Kronrod nodes in [0, 1], the last at the middle. */
const nodes = [
  0.991455371120812639206854697526329, 0.949107912342758524526189684047851,
  0.864864423359769072789712788640926, 0.741531185599394439863864773280788,
  0.586087235467691130294144845693013, 0.405845151377397166906606412076961,
  0.207784955007898467600689403773245, 0,
];

/** The Kronrod weights, one for each node. */
const kronrod = [
  0.02293532201052922496373200805897, 0.063092092629978553290700663189204,
  0.104790010322250183839876322541518, 0.140653259715525918745189590510238,
  0.16900472663926790282658342659855, 0.190350578064785409913256402421014,
  0.204432940075298892414161999234649, 0.209482141084727828012999174891714,
];

/** The Gauss weights, for the odd-numbered nodes: 1, 3, 5 and the middle. */
const gauss = [
  0.129484966168869693270611432679082, 0.27970539148927666790146777142378,
  0.381830050505118944950369775488975, 0.417959183673469387755102040816327,
];

/** One interval's estimate, with its error and the integral of |g|. */
interface Piece {
  readonly from: number;
  readonly to: number;
  readonly value: number;
  readonly error: number;
  readonly magnitude: number;
}

/** The integrand's values at a piece's nodes, reused from piece to piece. */
const pieceValues = new Float64Array(15);

/**
 * The 15-point Kronrod estimate over one interval, with QUADPACK's error
 * estimate from the 7-point Gauss one. Nothing where `g` has no value.
 */
function piece(
  g: (t: number) => number,
  from: number,
  to: number,
): Piece | undefined {
  const center = (from + to) / 2;
  const half = (to - from) / 2;
  const values = pieceValues;
  // The middle, then each pair of nodes either side of it.
  const mid = g(center);
  if (!Number.isFinite(mid)) return undefined;
  values[14] = mid;
  let k = kronrod[7]! * mid;
  let gs = gauss[3]! * mid;
  let magnitude = kronrod[7]! * Math.abs(mid);
  for (let i = 0; i < 7; i++) {
    const offset = half * nodes[i]!;
    const v = g(center - offset);
    const w = g(center + offset);
    if (!Number.isFinite(v) || !Number.isFinite(w)) return undefined;
    values[2 * i] = v;
    values[2 * i + 1] = w;
    k += kronrod[i]! * (v + w);
    magnitude += kronrod[i]! * (Math.abs(v) + Math.abs(w));
    if (i % 2 === 1) gs += gauss[(i - 1) / 2]! * (v + w);
  }
  const mean = k / 2;
  let spread = kronrod[7]! * Math.abs(mid - mean);
  for (let i = 0; i < 7; i++) {
    spread +=
      kronrod[i]! *
      (Math.abs(values[2 * i]! - mean) + Math.abs(values[2 * i + 1]! - mean));
  }
  const value = k * half;
  const scale = Math.abs(half);
  spread *= scale;
  let error = Math.abs((k - gs) * half);
  if (spread !== 0 && error !== 0) {
    error = spread * Math.min(1, ((200 * error) / spread) ** 1.5);
  }
  return { from, to, value, error, magnitude: magnitude * scale };
}

/**
 * How many intervals one integral may be split into: enough for sin(t²)
 * over a stretch where it waves a thousand times.
 */
const maxPieces = 1 << 14;

/**
 * How many pieces there are when the error is first checked for shrinking.
 * It's checked again each time the pieces double, and where it hasn't
 * halved since, while the piece with the largest error is
 * {@link narrow}, the integral is given up. Beside where an integral
 * diverges, every split lands on the piece at that end, which soon becomes
 * narrow while the error hardly changes. A wavy integrand's pieces all need
 * halving before its error shrinks, but none of them is narrow yet.
 */
const firstCheck = 16;

/** How narrow, as a part of the interval, a piece is to count as narrow. */
const narrow = 1e-6;

/**
 * The integral of `g` from `a` to `b` by adaptive Gauss–Kronrod quadrature,
 * to about 11 significant digits, or nothing where `g` has no value or it
 * can't be found to about 6. Neither end is evaluated, so either may be a
 * break where `g` has none.
 */
export function quadrature(
  g: (t: number) => number,
  a: number,
  b: number,
): number | undefined {
  if (a === b) return 0;
  const first = piece(g, a, b);
  if (!first) return undefined;
  // The pieces, as a heap with the largest error first.
  const pieces = new Heap();
  pieces.push(first);
  let value = first.value;
  let error = first.error;
  let magnitude = first.magnitude;
  const tolerance = () =>
    Math.max(1e-11 * Math.abs(value), 1e-12 * magnitude, Number.MIN_VALUE);
  // How large the error was when last checked, to stop when it no longer
  // shrinks.
  let checked = error;
  let nextCheck = firstCheck;
  const width = Math.abs(b - a);
  while (error > tolerance() && pieces.size < maxPieces) {
    // The piece with the largest error, halved.
    const worst = pieces.top();
    const { from, to } = worst;
    if (pieces.size >= nextCheck) {
      if (error > checked / 2 && Math.abs(to - from) < narrow * width) break;
      checked = error;
      nextCheck *= 2;
    }
    const middle = (from + to) / 2;
    if (middle <= Math.min(from, to) || middle >= Math.max(from, to)) break;
    const left = piece(g, from, middle);
    const right = piece(g, middle, to);
    if (!left || !right) return undefined;
    value += left.value + right.value - worst.value;
    error += left.error + right.error - worst.error;
    magnitude += left.magnitude + right.magnitude - worst.magnitude;
    pieces.replaceTop(left);
    pieces.push(right);
  }
  if (error > Math.max(1e-6 * Math.abs(value), 1e-9 * magnitude)) {
    return undefined;
  }
  return value;
}

/** A binary heap of pieces, with the largest error on top. */
class Heap {
  private readonly items: Piece[] = [];

  get size(): number {
    return this.items.length;
  }

  /** The piece with the largest error. */
  top(): Piece {
    return this.items[0]!;
  }

  push(item: Piece): void {
    const items = this.items;
    let i = items.length;
    items.push(item);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent]!.error >= item.error) break;
      items[i] = items[parent]!;
      i = parent;
    }
    items[i] = item;
  }

  /** Puts `item` in place of the piece on top. */
  replaceTop(item: Piece): void {
    const items = this.items;
    const n = items.length;
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      if (left >= n) break;
      const right = left + 1;
      const larger =
        right < n && items[right]!.error > items[left]!.error ? right : left;
      if (items[larger]!.error <= item.error) break;
      items[i] = items[larger]!;
      i = larger;
    }
    items[i] = item;
  }
}

/**
 * The integral of `g` from `from` to ∞, or to −∞ when `direction` is −1, by
 * {@link quadrature} after t = from ± s/(1 − s) takes the infinite interval
 * to one from 0 to 1. Nothing where `g` has no value or the integral can't
 * be found, as where it diverges.
 */
export function quadratureTo(
  g: (t: number) => number,
  from: number,
  direction: 1 | -1,
): number | undefined {
  const h = (s: number) => {
    const rest = 1 - s;
    return g(from + (direction * s) / rest) / (rest * rest);
  };
  const value = quadrature(h, 0, 1);
  return value === undefined ? undefined : direction * value;
}

/**
 * The integral of `g` from `a` to `b`, either or both of which may be
 * infinite, by {@link quadrature} or {@link quadratureTo}.
 */
export function quadratureBetween(
  g: (t: number) => number,
  a: number,
  b: number,
): number | undefined {
  if (a === b) return 0;
  if (a > b) {
    const swapped = quadratureBetween(g, b, a);
    return swapped === undefined ? undefined : -swapped;
  }
  if (Number.isFinite(a) && Number.isFinite(b)) return quadrature(g, a, b);
  if (Number.isFinite(a)) return quadratureTo(g, a, 1);
  if (Number.isFinite(b)) {
    const value = quadratureTo(g, b, -1);
    return value === undefined ? undefined : -value;
  }
  const [left, right] = [quadratureTo(g, 0, -1), quadratureTo(g, 0, 1)];
  return left === undefined || right === undefined ? undefined : right - left;
}

/**
 * The integral of `g` from `a` to `b`, where either end may be a break or
 * infinite: by double-exponential quadrature, which takes the ends to
 * infinity in a way that makes the integrand die away very quickly, so it
 * copes with a singularity at an end, as t^(−1/2) has at 0, and with an
 * infinite interval. An integrand that looks bounded at both finite ends is
 * tried first by {@link quadrature}, which is quicker there. Nothing where
 * it can't settle on a value, as where it diverges.
 */
export function improperQuadrature(
  g: (t: number) => number,
  a: number,
  b: number,
): number | undefined {
  if (a === b) return 0;
  if (a > b) {
    const swapped = improperQuadrature(g, b, a);
    return swapped === undefined ? undefined : -swapped;
  }
  let found: number | undefined;
  if (Number.isFinite(a) && Number.isFinite(b)) {
    // An integrand that stays bounded at both ends, as sin t/t does at 0,
    // is integrated more quickly by Gauss–Kronrod.
    found = boundedAtEnds(g, a, b) ? quadrature(g, a, b) : undefined;
    found ??= tanhSinh(g, a, b);
  } else if (Number.isFinite(a)) found = expSinh(g, a, 1);
  else {
    // From −∞ is the negative of out to −∞.
    const down = expSinh(g, Number.isFinite(b) ? b : 0, -1);
    const up = Number.isFinite(b) ? 0 : expSinh(g, 0, 1);
    found = down === undefined || up === undefined ? undefined : up - down;
  }
  return found;
}

/**
 * Whether `g` looks bounded at both ends of the interval from `a` to `b`:
 * about the same size very near each end as a little way in.
 */
function boundedAtEnds(
  g: (t: number) => number,
  a: number,
  b: number,
): boolean {
  const width = b - a;
  const scale = Math.max(1, Math.abs(g(a + width / 2)));
  return [
    [a + width * 1e-12, a + width * 1e-6],
    [b - width * 1e-12, b - width * 1e-6],
  ].every(([near, inward]) => {
    const [v, w] = [g(near!), g(inward!)];
    return (
      Number.isFinite(v) &&
      Number.isFinite(w) &&
      Math.abs(v - w) <= 1e-3 * scale
    );
  });
}

/** How many times double-exponential quadrature halves its step. */
const maxLevels = 7;

/**
 * One term of a double-exponential sum: the weighted integrand, and about
 * how much of the integral lies beyond its point toward the end it's
 * nearer, from the integrand's size and the distance left to that end. NaN
 * where the substitution has reached the end in floats or the integrand
 * overflows.
 */
type Term = (u: number) => { value: number; beyond: number } | number;

/**
 * Double-exponential quadrature of `term`, over the whole line: the step
 * halved until the sum settles. Each side of the sum ends where its terms
 * are negligible, or where `term` gives NaN, and there what lies beyond
 * must be negligible too, or the integral doesn't settle on a value, as
 * one that diverges doesn't.
 */
function doubleExponential(term: Term): number | undefined {
  // What lies beyond the outermost point reached on each side, where the
  // sum was cut off there.
  const outermost = { [-1]: 0, [1]: 0 } as Record<-1 | 1, number>;
  const beyond = { [-1]: 0, [1]: 0 } as Record<-1 | 1, number>;
  const cut = { [-1]: false, [1]: false } as Record<-1 | 1, boolean>;
  const valueAt = (u: number) => {
    const found = term(u);
    if (typeof found === "number") return found;
    const side = u < 0 ? -1 : 1;
    if (Math.abs(u) > Math.abs(outermost[side])) {
      outermost[side] = u;
      beyond[side] = found.beyond;
    }
    return found.value;
  };
  const middle = valueAt(0);
  if (Number.isNaN(middle)) return undefined;
  let sum = middle;
  let size = Math.abs(middle);
  // The reach on each side with the coarsest step: to where the terms are
  // negligible, or to the first point past the end, which finer steps fill
  // in up to.
  const reach = (direction: 1 | -1): number | undefined => {
    let small = 0;
    for (let k = 1; k <= reachLimit; k++) {
      const v = valueAt(direction * k);
      if (Number.isNaN(v)) {
        cut[direction] = true;
        return direction * k;
      }
      sum += v;
      size += Math.abs(v);
      small = Math.abs(v) <= 1e-18 * size ? small + 1 : 0;
      if (small >= 2) return direction * k;
    }
    return undefined;
  };
  const [low, high] = [reach(-1), reach(1)];
  if (low === undefined || high === undefined) return undefined;
  // Finer steps reach a little further, but not so much further that this
  // much beyond the ends could become negligible.
  if (beyond[-1] + beyond[1] > 1e-2 * size) return undefined;
  /**
   * Whether what's cut off beyond the ends reached is negligible. Floats
   * can't come nearer an end away from 0 than about 1e-16 of it, so where
   * the integrand runs off there, as 1/√(1 − t²) does at 1, as much as
   * 1e-8 of the integral may lie beyond.
   */
  const whole = () =>
    (!cut[-1] || beyond[-1] <= 1e-7 * size) &&
    (!cut[1] || beyond[1] <= 1e-7 * size);
  let step = 1;
  let previous = sum;
  let change = Infinity;
  for (let level = 1; level <= maxLevels; level++) {
    step /= 2;
    for (let u = low + step; u < high; u += 2 * step) {
      const v = valueAt(u);
      if (!Number.isNaN(v)) sum += v;
    }
    const estimate = sum * step;
    const now = Math.abs(estimate - previous);
    // Where it converges, the error is about the square of the last change,
    // so a change of 1e-7 leaves about 14 digits.
    const settled =
      now <= 1e-7 * Math.abs(estimate) || (estimate === 0 && previous === 0);
    if (level >= 3 && settled) return whole() ? estimate : undefined;
    // There, the changes soon shrink quickly; where they don't, as where it
    // diverges or waves without end, it won't settle.
    if (level >= 3 && now > change / 2) return undefined;
    change = now;
    previous = estimate;
  }
  return undefined;
}

/** How many points of the finest step a unit of u holds. */
const resolution = 2 ** maxLevels;

/** How far from 0 the substitutions are worked out, past where floats end. */
const reachLimit = 8;

/**
 * A table of `entry` at every point of the finest step from −reach to
 * reach, worked out the first time it's needed: each point's place and
 * weight don't depend on the interval, so they're worked out once.
 */
function table(
  entry: (u: number) => readonly [number, number],
): (u: number) => readonly [number, number] {
  let places: Float64Array | undefined;
  let weights: Float64Array | undefined;
  const middle = reachLimit * resolution;
  return (u) => {
    if (!places || !weights) {
      places = new Float64Array(2 * middle + 1);
      weights = new Float64Array(2 * middle + 1);
      for (let i = -middle; i <= middle; i++) {
        const [place, weight] = entry(i / resolution);
        places[i + middle] = place;
        weights[i + middle] = weight;
      }
    }
    const i = Math.round(u * resolution) + middle;
    return [places[i] ?? NaN, weights[i] ?? NaN];
  };
}

/** For tanh-sinh: 1 − tanh(π/2 sinh |u|), the distance to the end, and the weight. */
const tanhSinhAt = table((u) => {
  const s = (Math.PI / 2) * Math.sinh(Math.abs(u));
  const ch = Math.cosh(s);
  if (!Number.isFinite(ch)) return [0, 0];
  return [
    2 / (Math.exp(2 * s) + 1),
    ((Math.PI / 2) * Math.cosh(u)) / (ch * ch),
  ];
});

/** For exp-sinh: e^(π/2 sinh u), the distance from the start, and the weight. */
const expSinhAt = table((u) => {
  const e = Math.exp((Math.PI / 2) * Math.sinh(u));
  return [e, (Math.PI / 2) * Math.cosh(u) * e];
});

/**
 * Tanh-sinh quadrature from `a` to `b`: t = c + h tanh(π/2 sinh u), with
 * the distance to each end worked out directly, so points near an end are
 * as near as floats can put them without reaching it.
 */
function tanhSinh(
  g: (t: number) => number,
  a: number,
  b: number,
): number | undefined {
  const [c, h] = [(a + b) / 2, (b - a) / 2];
  return doubleExponential((u) => {
    if (Math.abs(u) >= reachLimit) return NaN;
    const [distance, weight] = tanhSinhAt(u);
    if (weight === 0) return NaN;
    const gap = h * distance;
    const t = u === 0 ? c : u > 0 ? b - gap : a + gap;
    if (t <= a || t >= b) return NaN;
    const v = g(t);
    if (!Number.isFinite(v)) return NaN;
    return { value: h * weight * v, beyond: Math.abs(v) * gap };
  });
}

/**
 * Exp-sinh quadrature from `from` out to ∞, or to −∞ when `direction` is
 * −1: t = from + direction · e^(π/2 sinh u). The integral comes back as
 * from `from` to the infinite end.
 */
function expSinh(
  g: (t: number) => number,
  from: number,
  direction: 1 | -1,
): number | undefined {
  const value = doubleExponential((u) => {
    if (Math.abs(u) >= reachLimit) return NaN;
    const [e, weight] = expSinhAt(u);
    if (!Number.isFinite(e) || !Number.isFinite(weight)) return NaN;
    const t = from + direction * e;
    if (t === from) return NaN;
    const v = g(t);
    if (!Number.isFinite(v)) return NaN;
    // Toward `from`, what's left is as long as e; out toward infinity, about
    // as long as t is far.
    const left = u < 0 ? e : Math.max(e, Math.abs(t));
    return { value: weight * v, beyond: Math.abs(v) * left };
  });
  return value === undefined ? undefined : direction * value;
}

/** What a stretch of an integral came to: a value, none, or not known. */
export type Stretch = number | "noValue" | "unknown";

/** The width of a cell of {@link cells}. */
const cellWidth = 1 / 4;

/** How many cells a block of {@link cells} sums. */
const blockSize = 64;

/** The most cells one integral is worked out from, before it's done whole. */
const maxCells = 1 << 18;

/**
 * How long, in milliseconds, {@link cells} may spend on one integrand in
 * all, across every call, working out cells and trying intervals it can't
 * integrate. Past that, it does neither, so an integrand that waves
 * millions of times, as sin(t²) does far out, can't keep a graph busy.
 */
const lifetimeBudget = 500;

/** How many intervals worked out whole {@link cells} remembers. */
const maxWholes = 4096;

/** Thrown when {@link cells} runs past its budget. */
const outOfBudget = Symbol("outOfBudget");

/**
 * The integral from `a` to `b` of an integrand that doesn't change, by
 * `stretch`, which integrates it over any interval: each cell of a fixed
 * grid is worked out once and remembered, with blocks of them summed, so
 * an integral over a long interval only works out the partial cells at its
 * ends anew. Intervals that need too many cells are worked out whole.
 *
 * It spends only so long on one integrand in all, and past that gives none
 * where there's more to do, as there is for sin(t²) far out, where it
 * waves millions of times. An interval
 * that couldn't be worked out whole isn't tried again, nor any containing
 * it.
 */
export function cells(
  stretch: (from: number, to: number) => Stretch,
): (a: number, b: number) => Stretch {
  const known = new Map<number, Stretch>();
  const blocks = new Map<number, Stretch>();
  const failed: [number, number][] = [];
  // Intervals worked out whole, as a graph asks for again as it's redrawn.
  const wholes = new Map<string, Stretch>();
  let spent = 0;
  /** Runs `work`, its time counted against the budget if `counts` says. */
  const timed = (
    work: () => Stretch,
    counts: (found: Stretch) => boolean,
  ): Stretch => {
    if (spent > lifetimeBudget) throw outOfBudget;
    const before = Date.now();
    const found = work();
    if (counts(found)) spent += Date.now() - before;
    return found;
  };
  const cell = (k: number): Stretch => {
    let found = known.get(k);
    if (found === undefined) {
      found = timed(
        () => stretch(k * cellWidth, (k + 1) * cellWidth),
        () => true,
      );
      known.set(k, found);
    }
    return found;
  };
  const block = (n: number): Stretch => {
    let found = blocks.get(n);
    if (found === undefined) {
      found = 0;
      for (let k = n * blockSize; k < (n + 1) * blockSize; k++) {
        found = add(found, cell(k));
        if (found === "noValue") break;
      }
      blocks.set(n, found);
    }
    return found;
  };
  // Cells `first` to `last`, not including `last`, from the end nearer 0,
  // so that where the budget runs out, the cells worked out are the ones
  // nearer 0, which more of a graph's integrals need.
  const sum = (first: number, last: number): Stretch => {
    let total: Stretch = 0;
    if (Math.abs(first) <= Math.abs(last)) {
      for (let k = first; k < last;) {
        const whole = k % blockSize === 0 && k + blockSize <= last;
        total = add(total, whole ? block(k / blockSize) : cell(k));
        if (total === "noValue") return total;
        k += whole ? blockSize : 1;
      }
    } else {
      for (let k = last; k > first;) {
        const whole = k % blockSize === 0 && k - blockSize >= first;
        total = add(total, whole ? block(k / blockSize - 1) : cell(k - 1));
        if (total === "noValue") return total;
        k -= whole ? blockSize : 1;
      }
    }
    return total;
  };
  const whole = (lo: number, hi: number): Stretch => {
    const key = `${lo},${hi}`;
    const done = wholes.get(key);
    if (done !== undefined) return done;
    if (failed.some(([from, to]) => lo <= from && to <= hi)) return "noValue";
    // Only a failed try counts: one that succeeds took no longer than an
    // answer needs.
    const found = timed(
      () => stretch(lo, hi),
      (result) => result === "noValue",
    );
    if (found === "noValue") failed.push([lo, hi]);
    else {
      if (wholes.size >= maxWholes) wholes.clear();
      wholes.set(key, found);
    }
    return found;
  };
  return (a, b) => {
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    const first = Math.ceil(lo / cellWidth);
    const last = Math.floor(hi / cellWidth);
    try {
      if (last - first > maxCells || first > last) {
        return orient(whole(lo, hi), a, b);
      }
      // The whole cells first, which are kept, then the partial ones.
      const inner = sum(first, last);
      const total = add(
        add(stretch(lo, first * cellWidth), inner),
        stretch(last * cellWidth, hi),
      );
      return orient(total, a, b);
    } catch (error) {
      if (error === outOfBudget) return "noValue";
      throw error;
    }
  };
}

/** Two stretches together: none if either has none, else unknown if either is. */
export function add(a: Stretch, b: Stretch): Stretch {
  if (a === "noValue" || b === "noValue") return "noValue";
  if (a === "unknown" || b === "unknown") return "unknown";
  return a + b;
}

/** The integral from `a` to `b`, given it from the lesser to the greater. */
function orient(value: Stretch, a: number, b: number): Stretch {
  return typeof value === "number" && a > b ? -value : value;
}
