import {
  eq,
  freeSymbols,
  integer,
  keyOf,
  substitute,
  union,
  type Node,
} from "@bamboo-math/structs";
import { differentiate } from "./differentiate.js";
import { exactlyWritten } from "./exact.js";
import { compileFloat } from "./float.js";
import { inline } from "./inline.js";
import { boundarySets, rangeOf } from "./curve.js";
import { takenApart, withCases } from "./pieces.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";
import { elementsBetween, solveSet } from "./solveSet.js";

// The points on a curve worth marking, as a graph marks them for clicking:
// where it crosses an axis, and where it turns.

/**
 * Why a {@link KeyPoint} is worth marking:
 *
 * - `zero`: the curve's value is `0` there. For `y` as a function of `x`,
 *   this is an x-intercept.
 * - `start`: the variable is `0` there. For `y` as a function of `x`, this
 *   is the y-intercept.
 * - `max` and `min`: a local maximum or minimum.
 */
export type KeyPointKind = "zero" | "start" | "max" | "min";

/**
 * A `KeyPoint` is a point on a curve worth marking on its graph, such as an
 * intercept or a local maximum. For `y` as a function of `x`, it's at `(t, v)`.
 * You get them from {@link compileKeyPoints}.
 */
export interface KeyPoint {
  /**
   * Every reason the point is worth marking:
   *
   * - `zero`: the curve's value is `0`. For `y` as a function of `x`, this is an
   *   x-intercept.
   * - `start`: the variable is `0`. For `y` as a function of `x`, this is the
   *   y-intercept.
   * - `max` and `min`: the curve is higher or lower here than anywhere nearby.
   *
   * There can be more than one. The origin on `x³ − x` is both a `zero` and the
   * `start`.
   */
  readonly kinds: readonly KeyPointKind[];
  /** The value of the curve's variable, usually the x-coordinate. */
  readonly t: number;
  /** The curve's value at `t`, usually the y-coordinate. */
  readonly v: number;
  /**
   * The same value as `t`, as exact math such as `−π/2`, to show to a reader. It's
   * missing when the point was only found by sampling, or when the solution depends on a
   * symbol without an exact value. At the `start`, it's always `0`.
   */
  readonly exactT?: Node;
  /**
   * The same value as `v`, as exact math. It's always `0` at a zero. Anywhere else
   * it's here only if `exactT` is and the curve has an exact value there: at
   * `x = √3/3`, the value of `x³ − x − 1` is `−1 − 2√3/9`.
   */
  readonly exactV?: Node;
}

/** Iterations enough to narrow any float range to adjacent floats. */
const iterations = 100;

/**
 * Finds the points on a curve that a graph usually marks: where it crosses the
 * axes, and its local maximums and minimums. Use it to put dots on a graph that
 * people can hover or click for coordinates.
 *
 * Call `compileKeyPoints` once per expression. It returns a function that you
 * call with the range that's in view, as in `keyPoints({ x: [-5, 5] }, 0.1)`.
 * You get back a list of {@link KeyPoint}s in order along the curve, each with its
 * coordinates and the reasons it's marked.
 *
 * Points are exact where they can be: Bamboo solves for the zeros and turning
 * points, so `x² − 2` gives `√2` and not only `1.414…`. When it can't solve for
 * them, as with the zeros of `x³ − x − 1`, it finds them by sampling the curve.
 *
 * What counts:
 *
 * - A turning point has to be higher or lower than the curve on both sides, so
 *   `x³` has none at `0`. A sharp corner, as `|x|` has, counts.
 * - A hole doesn't count, so `x²/x` has no zero at `0`. Neither do the ends of a
 *   curve, asymptotes, or places where it's flat. {@link specialPoints} finds
 *   holes, ends and asymptotes.
 * - For a piecewise function, each case has its own points where it applies. A
 *   place where the cases change counts if the curve's value there does.
 *
 * Sampling only sees a zero where the curve crosses the axis. Where it touches
 * the axis and turns back, as `(x − 1)²(x + 2)` would at `1`, a sampled curve
 * gives only a `min` or `max` there.
 *
 * For an equation that isn't solved for `y`, such as `x³ + y³ = 3xy`, use
 * {@link compileEquationKeyPoints}.
 *
 * @param node - The expression that gives the curve's height, such as `x² − 4`
 *   for the curve `y = x² − 4`. Build it with functions such as `power` from
 *   `@bamboo-math/structs`, or parse math that someone typed.
 * @param scope - The values of any other symbols and functions in the
 *   expression, such as `{ a: 2 }` for `ax²`. Pass `{}` if there are none.
 * @param variable - The name of the variable that runs along the curve, usually
 *   `"x"`.
 *
 * @returns A function that takes two arguments:
 *
 * - `ranges`: the lowest and highest value of the variable, under its name, as
 *   in `{ x: [-5, 5] }`. It throws a `TypeError` if the variable is missing.
 * - `step`: the distance between samples, for points that can't be solved for.
 *   It's also how far to each side a turning point is compared with the curve.
 *   Use the same one that you draw the curve with.
 *
 * @example
 * ```ts
 * import { compileKeyPoints } from "@bamboo-math/compute";
 * import { power, subtract } from "@bamboo-math/structs";
 *
 * const keyPoints = compileKeyPoints(subtract(power("x", 2), 4), {}, "x");
 * keyPoints({ x: [-5, 5] }, 0.1).map(({ kinds, t, v }) => ({ kinds, t, v }));
 * // → [{ kinds: ["zero"], t: -2, v: 0 },
 * //    { kinds: ["start", "min"], t: 0, v: -4 },
 * //    { kinds: ["zero"], t: 2, v: 0 }]
 * ```
 */
export function compileKeyPoints(
  node: Node,
  scope: Scope,
  variable: string,
): (
  ranges: Readonly<Record<string, readonly [number, number]>>,
  step: number,
) => KeyPoint[] {
  const cased = withCases(node, scope, variable);
  const pieces = cased && takenApart(cased, variable);
  const plain = keyPointsOf(node, scope, variable);
  if (!pieces) return plain;

  const f = compileFloat(node, scope, variable);
  const known = new Map<string, ReturnType<typeof keyPointsOf>>();
  const pointsOf = (piece: Node) => {
    const key = keyOf(piece);
    const found = known.get(key) ?? keyPointsOf(piece, scope, variable);
    known.set(key, found);
    return found;
  };
  return (ranges, step) => {
    const [from, to] = rangeOf(ranges, variable);
    const breaks = pieces.breaks(from, to, scope);
    const stretches = pieces.stretches(from, to, scope);
    if (!breaks || !stretches) return plain(ranges, step);
    const found: KeyPoint[] = [];
    const isBreak = (t: number) =>
      breaks.some((p) => Math.abs(p.at - t) <= 1e-9 * Math.max(1, Math.abs(t)));
    for (const { from: lo, to: hi, piece } of stretches) {
      if (typeof piece === "string") continue;
      for (const p of pointsOf(piece)({ [variable]: [lo, hi] }, step)) {
        if (!isBreak(p.t)) found.push(p);
      }
    }
    for (const [i, { at, exact }] of breaks.entries()) {
      const v = f(at);
      if (!Number.isFinite(v)) continue;
      // Near enough to stay in the cases beside it.
      const reach = Math.min(
        step,
        (at - (breaks[i - 1]?.at ?? -Infinity)) / 2,
        ((breaks[i + 1]?.at ?? Infinity) - at) / 2,
      );
      const isFlat = f(at - reach) === v || f(at + reach) === v;
      const turn = turnAt(f, at, reach);
      const kinds: KeyPointKind[] = [];
      if (at === 0) kinds.push("start");
      if (v === 0 && !isFlat) kinds.push("zero");
      if (turn) kinds.push(turn);
      if (!kinds.length) continue;
      const exactT = at === 0 ? integer(0) : numberOf(exact, scope);
      const exactV =
        exactT && exactlyWritten(substitute(cased, variable, exactT), scope);
      found.push({
        kinds,
        t: at,
        v,
        ...(exactT && { exactT }),
        ...(exactV && { exactV }),
      });
    }
    return merged(found, step);
  };
}

/** {@link compileKeyPoints} for a curve whose cases, if any, are ignored. */
function keyPointsOf(
  node: Node,
  scope: Scope,
  variable: string,
): ReturnType<typeof compileKeyPoints> {
  const f = compileFloat(node, scope, variable);
  const written = inline(node, scope, [variable]);
  const zeros = written && solved(written, variable);
  let slope: Node | undefined;
  try {
    slope = written && differentiate(written, variable);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  const turns = slope && turnsOf(slope, variable);
  /**
   * The curve's value at `t`, if it's exact, remembered by where `t` is,
   * since a family's solutions are built again for each range. `t` is put
   * into the tree, not the scope, which would value it as a float first:
   * sin x at x = π/2 is exactly 1, but sin 1.5707963267948966 isn't.
   */
  const values = new Map<number, Node | undefined>();
  const exactAt = (t: Node, at: number): Node | undefined => {
    if (!values.has(at)) {
      let value;
      try {
        value =
          written && exactlyWritten(substitute(written, variable, t), scope);
      } catch (error) {
        // A derivative's variable can't be given a value before it's
        // carried out.
        if (!(error instanceof TypeError)) throw error;
      }
      values.set(at, value);
    }
    return values.get(at);
  };

  return (ranges, step) => {
    const [from, to] = rangeOf(ranges, variable);
    const found: KeyPoint[] = [];
    const add = (kind: KeyPointKind, t: number, solved?: Node) => {
      const v = f(t);
      if (!Number.isFinite(v)) return;
      const exactT = solved && numberOf(solved, scope);
      const exactV =
        kind === "zero" ? integer(0) : exactT && exactAt(exactT, t);
      found.push({
        kinds: [kind],
        t,
        v,
        ...(exactT && { exactT }),
        ...(exactV && { exactV }),
      });
    };
    if (from <= 0 && 0 <= to) add("start", 0, integer(0));
    // Sampled once, and only if something isn't solved.
    let sampled: Sample[] | undefined;
    const points = () => (sampled ??= samples(f, from, to, step));

    const zerosHere = zeros && elementsBetween(zeros, scope, from, to);
    if (zerosHere) {
      for (const { at, exact } of zerosHere) add("zero", at, exact);
    } else {
      for (const t of sampledZeros(f, points())) add("zero", t);
    }

    const turnsHere = turns && elementsBetween(turns, scope, from, to);
    if (turnsHere) {
      for (const { at, exact } of turnsHere) {
        const kind = turnAt(f, at, step);
        if (kind) add(kind, at, exact);
      }
    } else {
      for (const { kind, t } of sampledTurns(f, points())) add(kind, t);
    }

    return merged(found, step);
  };
}

/**
 * `node` as a number, in the one spelling of its exact value, as `1/a` is
 * `1/2` with a = 2. Without symbols, it's itself when it has no exact
 * value; with them, nothing.
 */
function numberOf(node: Node, scope: Scope): Node | undefined {
  const value = exactlyWritten(node, scope);
  if (value) return value;
  return freeSymbols(node).length === 0 ? node : undefined;
}

/**
 * Where a curve with slope `slope` may turn, if it can be found: where the
 * slope is 0, and where it has no value, as at the corner of |x| − 1.
 */
function turnsOf(slope: Node, variable: string): Node | undefined {
  const zeros = solved(slope, variable);
  if (!zeros) return undefined;
  const sets = [zeros];
  for (const restriction of restrictions(slope, {}, variable)) {
    const boundaries = boundarySets(restriction, variable);
    if (!boundaries) return undefined;
    sets.push(...boundaries.map(({ set }) => set));
  }
  return sets.length === 1 ? zeros : union(...sets);
}

/** The solutions of `node = 0` for `variable`, if they can be found. */
function solved(node: Node, variable: string): Node | undefined {
  const solving = solveSet(eq(node, 0), variable);
  return solving.set;
}

/**
 * Whether `t`, where the derivative is 0, is a maximum or minimum: above
 * or below the curve a step either side, as x³ isn't at 0.
 */
function turnAt(
  f: (t: number) => number,
  t: number,
  step: number,
): "max" | "min" | undefined {
  const [left, v, right] = [f(t - step), f(t), f(t + step)];
  if (![left, v, right].every(Number.isFinite)) return undefined;
  if (v > left && v > right) return "max";
  if (v < left && v < right) return "min";
  return undefined;
}

/** The samples of `f` every `step` from `from` to `to`, and at each end. */
function samples(
  f: (t: number) => number,
  from: number,
  to: number,
  step: number,
): Sample[] {
  const at = (t: number): Sample => ({ t, v: f(t) });
  const points = [at(from)];
  for (let k = Math.floor(from / step) + 1; k * step < to; k++) {
    points.push(at(k * step));
  }
  points.push(at(to));
  return points;
}

/** A value of a curve's function, and where. */
interface Sample {
  readonly t: number;
  readonly v: number;
}

/**
 * Where `f` crosses 0 between samples: by bisection between each two of
 * opposite sign, keeping only what comes close to 0 (a pole or a jump
 * changes sign too), and at a sample that is 0 between two that aren't.
 */
function sampledZeros(
  f: (t: number) => number,
  points: readonly Sample[],
): number[] {
  const zeros: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    if (a.v === 0) {
      const [before, after] = [points[i - 1]?.v, points[i + 1]?.v];
      if (before !== 0 && after !== 0) zeros.push(a.t);
      continue;
    }
    const b = points[i + 1];
    if (!b || b.v === 0 || !Number.isFinite(a.v + b.v)) continue;
    if (Math.sign(a.v) === Math.sign(b.v)) continue;
    let [lo, hi] = [a, b];
    for (let k = 0; k < iterations; k++) {
      const t = (lo.t + hi.t) / 2;
      if (t === lo.t || t === hi.t) break;
      const v = f(t);
      if (!Number.isFinite(v)) break;
      if (Math.sign(v) === Math.sign(lo.v)) lo = { t, v };
      else hi = { t, v };
    }
    const nearest = Math.abs(lo.v) < Math.abs(hi.v) ? lo : hi;
    // A root is ever nearer 0; a pole or jump stays at least as far from
    // it as the samples either side.
    if (Math.abs(nearest.v) < 1e-6 * Math.min(Math.abs(a.v), Math.abs(b.v))) {
      zeros.push(nearest.t);
    }
  }
  return zeros;
}

/**
 * Where `f` turns between samples: by golden-section search around each
 * sample above (or below) both its neighbours, keeping only what stays
 * near the sample's value. A turn rises past its highest sample by less
 * than that sample rises past its neighbours; a pole rises without end.
 */
function sampledTurns(
  f: (t: number) => number,
  points: readonly Sample[],
): { kind: "max" | "min"; t: number }[] {
  const turns: { kind: "max" | "min"; t: number }[] = [];
  for (let i = 1; i + 1 < points.length; i++) {
    const [a, b, c] = [points[i - 1]!, points[i]!, points[i + 1]!];
    if (!Number.isFinite(a.v + b.v + c.v)) continue;
    const kind =
      b.v > a.v && b.v > c.v ? "max" : b.v < a.v && b.v < c.v ? "min" : "";
    if (!kind) continue;
    // Search for the highest point of `sign · f`.
    const sign = kind === "max" ? 1 : -1;
    const g = (t: number) => sign * f(t);
    const ratio = (Math.sqrt(5) - 1) / 2;
    let [lo, hi] = [a.t, c.t];
    let p = hi - ratio * (hi - lo);
    let q = lo + ratio * (hi - lo);
    let [gp, gq] = [g(p), g(q)];
    for (let k = 0; k < iterations && p < q; k++) {
      if (!Number.isFinite(gp + gq)) break;
      if (gp < gq) {
        [lo, p, gp] = [p, q, gq];
        q = lo + ratio * (hi - lo);
        gq = g(q);
      } else {
        [hi, q, gq] = [q, p, gp];
        p = hi - ratio * (hi - lo);
        gp = g(p);
      }
    }
    const t = (lo + hi) / 2;
    const reached = g(t);
    const rise = sign * b.v - Math.min(sign * a.v, sign * c.v);
    if (Number.isFinite(reached) && reached - sign * b.v <= rise) {
      turns.push({ kind, t });
    }
  }
  return turns;
}

/** The order a key point's kinds are listed in. */
const order: readonly KeyPointKind[] = ["start", "zero", "max", "min"];

/**
 * Key points in order, each place once: points within a thousandth of a
 * step are one, with all their kinds, and the exact values of any.
 */
function merged(points: KeyPoint[], step: number): KeyPoint[] {
  const sorted = points.sort((a, b) => a.t - b.t);
  const result: KeyPoint[] = [];
  for (const point of sorted) {
    const last = result.at(-1);
    if (last && Math.abs(point.t - last.t) <= step * 1e-3) {
      const exactT = last.exactT ?? point.exactT;
      const exactV = last.exactV ?? point.exactV;
      result[result.length - 1] = {
        ...last,
        kinds: order.filter(
          (k) => last.kinds.includes(k) || point.kinds.includes(k),
        ),
        ...(exactT && { exactT }),
        ...(exactV && { exactV }),
      };
    } else result.push(point);
  }
  return result;
}
