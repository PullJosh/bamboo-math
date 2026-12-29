import {
  eq,
  keyOf,
  substitute,
  type Condition,
  type Node,
  type Relation,
} from "@bamboo-math/structs";
import { bandsIn, type BandPoint } from "./bands.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { compileHolds, holds, relationsOf } from "./holds.js";
import { findLimit, provenInfinite } from "./limit.js";
import {
  caseBoundaries,
  pieceAt,
  takenApart,
  variantsOf,
  withCases,
} from "./pieces.js";
import { compileRange } from "./range.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";
import { elementsBetween, solveSet, type SetElement } from "./solveSet.js";
import { limitNear } from "./nearby.js";

// Where a curve y = f(x) starts, stops or breaks, and sampling it for a
// graph. The places come from solving the boundaries of the expression's
// restrictions exactly; what happens at each is read from the values just
// beside it. What can't be solved is found by sampling, more roughly.

/**
 * The value an expression approaches from one side of a point: a number,
 * ±Infinity, or undefined when it has no value on that side.
 */
export type Limit = number | undefined;

/**
 * A place where a curve breaks, starts or stops,
 * from {@link specialPoints}. It lies on the boundary of one of the
 * expression's restrictions, or where the cases of a piecewise function change.
 */
export interface SpecialPoint {
  /**
   * What happens to the curve at the point:
   *
   * - `hole`: no value at the point, but the same finite limit from both
   *   sides, as for `x²/x` at `0`.
   * - `pole`: the curve runs off to ±∞ from at least one side, as `1/x` does
   *   at `0`.
   * - `jump`: a different finite limit from each side, as for `|x|/x` at `0`,
   *   or the same one from both and another value at the point.
   * - `edge`: values on one side only, as for `√x` at `0`. The edge is closed
   *   when `value` is set.
   * - `isolated`: a value at the point and none on either side.
   */
  readonly kind: "hole" | "pole" | "jump" | "edge" | "isolated";
  /** The point's position, as a float. */
  readonly at: number;
  /**
   * The point's position, exactly, as solved, such
   * as `π/2`.
   */
  readonly exact: Node;
  /**
   * The curve's value at the point, or `undefined`
   * when it has none there.
   */
  readonly value: number | undefined;
  /**
   * The limit as the variable approaches the point
   * from below: a number, `±Infinity`, or `undefined` when the curve has no
   * values on that side.
   */
  readonly left: Limit;
  /**
   * The limit as the variable approaches the point
   * from above, in the same form as `left`.
   */
  readonly right: Limit;
}

/** Whether two limits are the same, allowing for rounding if they're finite. */
const same = (a: number, b: number) =>
  a === b ||
  (Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)));

/**
 * What happens to `f` at a boundary point `at`, or nothing if it's
 * continuous there. Whether there's a value at the point comes from its
 * restrictions, not from `f`, since rounding can put a float just across a
 * boundary: `sin π` is 1.2 × 10⁻¹⁶ in floating point, which would give
 * sin x / sin x a value at π. An `included` point (the boundary of a `≤` or
 * `≥`) takes its value from the side with one.
 */
function classify(
  f: (t: number) => number,
  at: number,
  exact: Node,
  included: boolean,
): SpecialPoint | undefined {
  const left = limitNear(f, at, -1);
  const right = limitNear(f, at, 1);
  const here = f(at);
  const finite = (n: number | undefined) =>
    n !== undefined && Number.isFinite(n) ? n : undefined;
  const side =
    left === undefined
      ? finite(right)
      : right === undefined
        ? finite(left)
        : undefined;
  // The side's limit, or the value at the point when they agree, since an
  // extrapolated limit carries a little noise: √x at 0 is exactly 0.
  const value = !included
    ? undefined
    : side === undefined
      ? finite(here)
      : finite(here) !== undefined && same(here, side)
        ? here
        : side;
  return kindOf({ at, exact, value, left, right });
}

/**
 * What a curve does at a point, from its value and limits there, or nothing
 * if it's continuous.
 */
function kindOf(point: Omit<SpecialPoint, "kind">): SpecialPoint | undefined {
  const { value, left, right } = point;
  const infinite = [left, right].some(
    (l) => l !== undefined && !Number.isFinite(l),
  );
  if (left === undefined && right === undefined) {
    return value === undefined ? undefined : { kind: "isolated", ...point };
  }
  if (infinite) return { kind: "pole", ...point };
  if (left === undefined || right === undefined) {
    return { kind: "edge", ...point };
  }
  if (!same(left, right)) return { kind: "jump", ...point };
  if (value !== undefined && same(left, value)) return undefined;
  return { kind: value === undefined ? "hole" : "jump", ...point };
}

/** How a special point is told from its place: {@link classify}, usually. */
type Classifier = (
  at: number,
  exact: Node,
  included: boolean,
) => SpecialPoint | undefined;

/**
 * A curve with cases, taken apart for finding its special points: the places
 * where its cases change, what else each case needs, and what happens at a
 * place, from the case that holds there and the ones right beside it. So a
 * case that holds on a stretch too narrow to sample still counts.
 */
interface CurveCases {
  readonly boundaries: readonly Boundary[];
  /** Nothing when the places where the cases change can't be solved for. */
  readonly classify: Classifier | undefined;
  /** A name for what the curve is at a place, the same within each case. */
  readonly caseNear: (t: number) => string;
}

function curveCases(
  node: Node,
  scope: Scope,
  variable: string,
  where: readonly Condition[] = [],
): CurveCases | undefined {
  const written = withCases(node, scope, variable);
  if (!written) return undefined;
  const edges = caseBoundaries(written, variable);
  const variants = variantsOf(written, variable);
  if (!edges || !variants) return undefined;
  const boundaries: Boundary[] = [
    ...edges.map((edge) => ({
      restriction: edge,
      // Whether a case holds at its edge is asked there.
      sets: edgeSets(edge, variable),
    })),
    ...variants.flatMap((v) => boundariesOf(v, scope, variable)),
    ...where.map((restriction) => ({
      restriction,
      sets: boundarySets(restriction, variable),
    })),
  ];
  const caseNear = (t: number) => {
    const piece = pieceAt(written, variable, t, scope);
    return typeof piece === "string" ? piece : keyOf(piece);
  };
  const pieces = takenApart(written, variable);
  if (!pieces) return { boundaries, classify: undefined, caseNear };

  const compiled = new Map<string, (t: number) => number>();
  const valueOf = (piece: Node) => {
    const key = keyOf(piece);
    let f = compiled.get(key);
    if (!f) {
      f = restricted(compileFloat(piece, scope, variable), where, scope, [
        variable,
      ]);
      compiled.set(key, f);
    }
    return f;
  };
  const limitFrom = (at: number, side: 1 | -1): Limit => {
    const piece = pieces.beside(at, side, scope);
    if (typeof piece === "string") return undefined;
    return limitNear(valueOf(piece), at, side);
  };
  const classifyCase: Classifier = (at, exact) => {
    const piece = pieces.at(exact, scope);
    const here = { ...scope, [variable]: exact };
    const hasValue =
      typeof piece !== "string" &&
      [...restrictions(piece, scope, variable), ...where].every(
        (r) => holds(r, here) === true,
      );
    const value = hasValue
      ? evaluateFloat(substitute(piece, variable, exact), scope)
      : NaN;
    return kindOf({
      at,
      exact,
      value: Number.isFinite(value) ? value : undefined,
      left: limitFrom(at, -1),
      right: limitFrom(at, 1),
    });
  };
  return { boundaries, classify: classifyCase, caseNear };
}

/** An edge's solutions. None where its sides are always equal, or never are. */
function edgeSets(edge: Relation, variable: string): Boundary["sets"] {
  const { set, problem } = solveSet(edge, variable);
  if (problem?.kind === "noVariable") return [];
  return problem ? undefined : [{ set, included: true }];
}

/** A restriction with the solutions of each of its boundaries, if solved. */
interface Boundary {
  readonly restriction: Condition;
  /**
   * The solutions of each link as an equation, and whether they're in the
   * domain: true for `≤` and `≥`, false for `≠`, `<` and `>`.
   */
  readonly sets:
    readonly { readonly set: Node; readonly included: boolean }[] | undefined;
}

/**
 * The boundaries of `node`'s restrictions, and of `where`, each solved with
 * `solveSet`.
 */
function boundariesOf(
  node: Node,
  scope: Scope,
  variable: string,
  where: readonly Condition[] = [],
): Boundary[] {
  return [...restrictions(node, scope, variable), ...where].map(
    (restriction) => ({
      restriction,
      sets: boundarySets(restriction, variable),
    }),
  );
}

/**
 * The solutions of each link of each relation in `restriction` as an
 * equation, and whether they're in the domain: true for `≤` and `≥`, false
 * for `≠`, `<` and `>`. Nothing if one can't be solved.
 */
export function boundarySets(
  restriction: Condition,
  variable: string,
): { set: Node; included: boolean }[] | undefined {
  const sets: { set: Node; included: boolean }[] = [];
  for (const { operands, operators } of relationsOf(restriction)) {
    for (let i = 0; i + 1 < operands.length; i++) {
      const solving = solveSet(eq(operands[i]!, operands[i + 1]!), variable);
      if (solving.problem) return undefined;
      const included = operators[i] === "le" || operators[i] === "ge";
      sets.push({ set: solving.set, included });
    }
  }
  return sets;
}

/**
 * The special points among `boundaries`' solutions from `from` to `to`, and
 * `smooth`, the solutions where the curve goes on unbroken.
 */
function pointsBetween(
  classifier: Classifier,
  boundaries: readonly Boundary[],
  scope: Scope,
  from: number,
  to: number,
  refine?: (p: SpecialPoint) => SpecialPoint,
): { points: SpecialPoint[]; smooth: number[]; unsolved: Condition[] } {
  const found: (SetElement & { included: boolean })[] = [];
  const unsolved: Condition[] = [];
  for (const { restriction, sets } of boundaries) {
    const elements = sets?.map(({ set, included }) =>
      elementsBetween(set, scope, from, to)?.map((e) => ({ ...e, included })),
    );
    if (!elements || elements.some((e) => e === undefined)) {
      unsolved.push(restriction);
      continue;
    }
    for (const each of elements) found.push(...each!);
  }
  // One point from several boundaries is in the domain only if every one
  // of them includes it.
  const merged: (SetElement & { included: boolean })[] = [];
  for (const p of found.sort((a, b) => a.at - b.at)) {
    const last = merged.at(-1);
    if (last && same(last.at, p.at)) last.included &&= p.included;
    else merged.push({ ...p });
  }
  const points: SpecialPoint[] = [];
  const smooth: number[] = [];
  for (const { at, exact, included } of merged) {
    const point = classifier(at, exact, included);
    if (point) points.push(point);
    else smooth.push(at);
  }
  // Exact limits are worth finding for a few points, not for every pole of
  // tan x zoomed far out.
  const refined =
    refine && points.length <= maxRefined ? points.map(refine) : points;
  return { points: refined, smooth, unsolved };
}

/** How many special points in a range have their limits found exactly. */
const maxRefined = 64;

/**
 * A refiner for `node`'s special points: each finite limit beside a hole,
 * jump or edge found exactly by `findLimit`, where it can be, in place of
 * the estimate from values nearby. Remembers what it finds, so a graph
 * refining the same points frame after frame finds each once.
 */
function refinerFor(
  node: Node,
  scope: Scope,
  variable: string,
): (p: SpecialPoint) => SpecialPoint {
  const known = new Map<string, number | undefined>();
  const exactly = (point: Node, side: "left" | "right") => {
    const key = `${side} ${keyOf(point)}`;
    if (!known.has(key)) {
      const found = findLimit(node, variable, point, { side, scope });
      const value =
        found.value && found.value.kind !== "approximate"
          ? evaluateFloat(found.value, scope)
          : undefined;
      known.set(key, Number.isFinite(value) ? value : undefined);
    }
    return known.get(key);
  };
  return (p) => {
    if (p.kind === "pole" || p.kind === "isolated") return p;
    const sharpen = (limit: Limit, side: "left" | "right") =>
      limit === undefined || !Number.isFinite(limit)
        ? limit
        : (exactly(p.exact, side) ?? limit);
    const [left, right] = [sharpen(p.left, "left"), sharpen(p.right, "right")];
    // A value taken from a side's limit is as exact as that limit now is.
    const value =
      p.value === undefined
        ? undefined
        : p.value === p.left
          ? left
          : p.value === p.right
            ? right
            : p.value;
    return { ...p, value, left, right };
  };
}

/**
 * A test of whether a pole of `node` is an asymptote the graph can draw: a
 * side whose limit is ±∞ by the rules, not only by values nearby. Remembers
 * what it finds, as `refinerFor` does.
 */
function asymptoteProver(
  node: Node,
  scope: Scope,
  variable: string,
): (p: SpecialPoint) => boolean {
  const known = new Map<string, boolean>();
  return (p) => {
    const key = keyOf(p.exact);
    if (!known.has(key)) {
      const sides = (["left", "right"] as const).filter((side) => {
        const limit = side === "left" ? p.left : p.right;
        return limit !== undefined && !Number.isFinite(limit);
      });
      known.set(
        key,
        sides.some((side) =>
          provenInfinite(node, variable, p.exact, side, scope),
        ),
      );
    }
    return known.get(key)!;
  };
}

/**
 * Finds where the curve `y = node` breaks, starts
 * or stops for `variable` between `from` and `to`, such as the pole of `1/x`
 * at `0` or the edge of `√x` at `0`.
 *
 * The candidates are the solutions of the boundaries of the expression's
 * {@link restrictions}, found exactly with {@link solveSet}, so `tan x` has a
 * pole at every `π/2 + kπ` in the range. Each is then classified by the
 * curve's values beside it, and the ones where the curve is continuous are
 * dropped.
 *
 * The places where a piecewise function's cases change are candidates too, so
 * `x` for `x < 1` and `3` for `x ≥ 1` has a jump at `1`.
 *
 * @returns `points`, the special points in increasing order, and
 * `unsolved`, the restrictions whose boundaries couldn't be solved or have
 * too many solutions in the range to list. A graph has to find what happens
 * at those by sampling, as {@link compileCurve} does.
 *
 * @example
 * ```ts
 * import { specialPoints } from "@bamboo-math/compute";
 * import { divide } from "@bamboo-math/structs";
 *
 * specialPoints(divide(1, "x"), {}, "x", -5, 5).points;
 * // → [{ kind: "pole", at: 0, left: -Infinity, right: Infinity, … }]
 * ```
 */
export function specialPoints(
  node: Node,
  scope: Scope,
  variable: string,
  from: number,
  to: number,
): { points: SpecialPoint[]; unsolved: Condition[] } {
  const f = compileFloat(node, scope, variable);
  const cases = curveCases(node, scope, variable);
  const boundaries = cases?.boundaries ?? boundariesOf(node, scope, variable);
  const classifier: Classifier =
    cases?.classify ??
    ((at, exact, included) => classify(f, at, exact, included));
  const refine = refinerFor(node, scope, variable);
  const { points, unsolved } = pointsBetween(
    classifier,
    boundaries,
    scope,
    from,
    to,
    refine,
  );
  return { points, unsolved };
}

/**
 * A point of a sampled curve, from
 * {@link compileCurve}.
 */
export interface CurvePoint {
  /** The value of the curve's variable. */
  readonly t: number;
  /**
   * The curve's value at `t`. At the end of a piece
   * next to a pole it is `Infinity` or `-Infinity`, in the direction the
   * curve runs off.
   */
  readonly v: number;
}

export type { BandPoint };

/** Options for {@link compileCurve}. */
export interface CurveOptions {
  /**
   * Extra restrictions on the curve, such as
   * `x < 0` to draw it only left of `0`. The curve has no value where any of
   * them fails, and their boundaries are found exactly, like those of its
   * own restrictions. To draw a {@link DenseBranch} only where it's dense,
   * pass the `where` that {@link denseBranches} returns.
   */
  readonly where?: readonly Condition[];
}

/**
 * A curve sampled over a range, ready to draw,
 * from the function {@link compileCurve} returns.
 */
export interface CurveSample {
  /**
   * The unbroken stretches of the curve, in order,
   * each to be drawn as one polyline.
   */
  readonly pieces: readonly (readonly CurvePoint[])[];
  /**
   * The stretches where the curve goes up and down
   * more often than it's sampled, as `cos(2^x)` does past some `x`, in order.
   * Drawn with a line that has any width, the curve covers everything there
   * from its lowest value to its highest, so each is to be filled between
   * them. The pieces, holes, dots and asymptotes leave these stretches out.
   */
  readonly bands: readonly (readonly BandPoint[])[];
  /**
   * Points missing from the curve, usually drawn
   * as open circles, such as the hole in `x²/x` at `0`.
   */
  readonly holes: readonly CurvePoint[];
  /**
   * Points where the curve ends with a value, as
   * `√x` ends at `(0, 0)`, and points that stand apart from the rest of it.
   * These are usually drawn as filled dots.
   */
  readonly dots: readonly CurvePoint[];
  /**
   * The positions of the curve's vertical
   * asymptotes in the range: the poles whose position is solved exactly and
   * whose run to ±∞ is proven by the rules of limits. A pole found only by
   * sampling, or one whose limits are only estimated, still breaks the
   * curve into pieces but isn't listed here.
   */
  readonly asymptotes: readonly number[];
}

/** How far a value must grow, past its neighbours, to count as a pole. */
const poleGrowth = 1e6;

/**
 * Prepares the curve `y = node` in `variable` for
 * drawing, and returns a function that samples it over a range. Calling
 * that function with `(ranges, step)`, as in `({ x: [-5, 5] }, 0.1)`, samples
 * the curve at every multiple of `step` in the variable's range, and at both
 * ends.
 *
 * The samples are cut into pieces at the curve's {@link specialPoints}, and
 * each piece ends exactly at a hole, edge, jump or pole, at the curve's limit
 * there. So `√x` starts at `(0, 0)` however it's sampled, `1/x` runs to ±∞
 * on each side of `0`, and `sin x / sin x` has a hole at every `kπ`. Holes,
 * ends of pieces and lone points are listed so they can be marked, and each
 * pole that's proven gives an asymptote. The restrictions' boundaries are solved once,
 * here, and their solutions in each range are listed when sampling.
 *
 * Where a boundary can't be solved, or has too many solutions in the range to
 * list, the samples are searched instead. A curve that stops between two
 * samples is followed to where it stops by bisection, and two samples that
 * change sign or sit beside a peak are searched for a pole between them. This
 * finds the poles of `tan(x³)` and `1/sin²(x³)`, but it can miss a hole, or a
 * pole that grows as slowly as a logarithm's. Poles found this way break
 * the curve but give no asymptote, since their place is only estimated.
 *
 * A piecewise function's curve is cut where its cases change too, and the
 * places where they change are searched for between samples if they can't be
 * solved.
 *
 * Where the curve turns back more than about once every two steps,
 * samples of it would only show a pattern of their own. Those stretches are
 * given as `bands` instead, which don't depend on where the samples are. They're
 * found by bounding the curve's values between samples, and by looking closer
 * wherever the bounds leave room for more than the samples show.
 *
 * @example
 * ```ts
 * import { compileCurve } from "@bamboo-math/compute";
 * import { divide } from "@bamboo-math/structs";
 *
 * const sample = compileCurve(divide(1, "x"), {}, "x");
 * const { pieces, asymptotes } = sample({ x: [-2, 2] }, 1);
 * // pieces    → [[(-2, -0.5), (-1, -1), (0, -∞)], [(0, ∞), (1, 1), (2, 0.5)]]
 * // asymptotes → [0]
 * ```
 */
export function compileCurve(
  node: Node,
  scope: Scope,
  variable: string,
  { where = [] }: CurveOptions = {},
): (
  ranges: Readonly<Record<string, readonly [number, number]>>,
  step: number,
) => CurveSample {
  const f = restricted(compileFloat(node, scope, variable), where, scope, [
    variable,
  ]);
  const between = compileRange(node, scope, variable);
  const cases = curveCases(node, scope, variable, where);
  const boundaries =
    cases?.boundaries ?? boundariesOf(node, scope, variable, where);
  const classifier: Classifier =
    cases?.classify ??
    ((at, exact, included) => classify(f, at, exact, included));
  const refine = refinerFor(node, scope, variable);
  const proven = asymptoteProver(node, scope, variable);
  const value = (t: number) => {
    const v = f(t);
    return Number.isFinite(v) ? v : NaN;
  };

  /** The last point with a value, going from `t` (with one) toward `u`. */
  const lastDefined = (t: number, u: number): CurvePoint => {
    let [defined, undefined_] = [t, u];
    for (let i = 0; i < 64; i++) {
      const middle = (defined + undefined_) / 2;
      if (middle === defined || middle === undefined_) break;
      if (Number.isNaN(value(middle))) undefined_ = middle;
      else defined = middle;
    }
    return { t: defined, v: value(defined) };
  };

  /** A pole between two samples of opposite sign, by bisection. */
  const poleAcross = (a: CurvePoint, b: CurvePoint): number | undefined => {
    const start = Math.max(1, Math.abs(a.v), Math.abs(b.v));
    let [lo, hi] = [a, b];
    for (let i = 0; i < 64; i++) {
      const t = (lo.t + hi.t) / 2;
      if (t === lo.t || t === hi.t) break;
      const v = value(t);
      if (Number.isNaN(v)) return undefined;
      if (Math.sign(v) === Math.sign(lo.v)) lo = { t, v };
      else hi = { t, v };
    }
    const reached = Math.min(Math.abs(lo.v), Math.abs(hi.v));
    return reached > poleGrowth * start ? (lo.t + hi.t) / 2 : undefined;
  };

  /** A pole between two samples of the same sign, by ternary search. */
  const poleWithin = (a: CurvePoint, b: CurvePoint): number | undefined => {
    const start = Math.max(1, Math.abs(a.v), Math.abs(b.v));
    let [lo, hi] = [a.t, b.t];
    for (let i = 0; i < 100; i++) {
      const [p, q] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3];
      if (p === lo || q === hi) break;
      const [vp, vq] = [Math.abs(f(p)), Math.abs(f(q))];
      if (Number.isNaN(vp) || Number.isNaN(vq)) return undefined;
      if (vp < vq) lo = p;
      else hi = q;
    }
    const t = (lo + hi) / 2;
    const reached = Math.abs(f(t));
    // ±∞ or NaN at the very middle (as for 1/0) is a pole too.
    const pole = !(reached <= poleGrowth * start);
    return pole && t > a.t && t < b.t ? t : undefined;
  };

  /**
   * The last point of one case and the first of the next, between two places
   * in different cases, by bisection.
   */
  const caseChange = (
    a: number,
    b: number,
  ): [CurvePoint, CurvePoint] | undefined => {
    if (!cases) return undefined;
    let [lo, hi] = [a, b];
    const first = cases.caseNear(lo);
    if (first === cases.caseNear(hi)) return undefined;
    for (let i = 0; i < 64; i++) {
      const t = (lo + hi) / 2;
      if (t === lo || t === hi) break;
      if (cases.caseNear(t) === first) lo = t;
      else hi = t;
    }
    const [before, after] = [value(lo), value(hi)];
    if (Number.isNaN(before) || Number.isNaN(after)) return undefined;
    return [
      { t: lo, v: before },
      { t: hi, v: after },
    ];
  };

  return (ranges, step) => {
    const [start, end] = rangeOf(ranges, variable);
    const places = [start];
    for (let k = Math.floor(start / step) + 1; k * step < end; k++) {
      places.push(k * step);
    }
    places.push(end);
    const found = bandsIn(f, between, places, where.length === 0);
    const more = found.between;
    const pieces: CurvePoint[][] = [];
    const holes: CurvePoint[] = [];
    const dots: CurvePoint[] = [];
    const asymptotes: number[] = [];

    // The pieces are what's outside the bands.
    let reached = start;
    for (const band of found.bands) {
      if (band[0]!.t > reached) sampleFrom(reached, band[0]!.t);
      reached = band.at(-1)!.t;
    }
    if (reached < end || start === end) sampleFrom(reached, end);

    function sampleFrom(from: number, to: number) {
      const { points, smooth, unsolved } = pointsBetween(
        classifier,
        boundaries,
        scope,
        from,
        to,
        refine,
      );
      const inside = points.filter((p) => p.at > from && p.at < to);
      // Two cases can meet at a corner.
      const corners = cases ? smooth : [];
      for (const p of inside) {
        if (p.kind === "pole" && proven(p)) asymptotes.push(p.at);
        if (p.value !== undefined) dots.push({ t: p.at, v: p.value });
        if (p.kind === "hole") {
          holes.push({ t: p.at, v: (p.left! + p.right!) / 2 });
          continue;
        }
        // Each side that ends at a finite value the point doesn't have ends
        // in a hole, beside a pole too: 2^(1/x) runs into (0, 0) from the left.
        const limits =
          p.left !== undefined && p.right !== undefined && same(p.left, p.right)
            ? [p.left]
            : [p.left, p.right];
        for (const limit of limits) {
          if (limit === undefined || !Number.isFinite(limit)) continue;
          if (p.value !== undefined && same(limit, p.value)) continue;
          holes.push({ t: p.at, v: limit });
        }
      }

      /**
       * Where a piece ends at a special point: its limit from that side, or
       * the value at the point when they agree, which is exact where the
       * limit, extrapolated, carries a little noise.
       */
      const endAt = (p: SpecialPoint, limit: Limit): Limit =>
        limit !== undefined && p.value !== undefined && same(limit, p.value)
          ? p.value
          : limit;

      /** Where the curve begins or stops at an end of the range. */
      const endOfRange = (t: number, side: "left" | "right"): Limit => {
        const p = points.find(({ at }) => at === t);
        // The value at a jump is on neither side of it.
        return p?.kind === "jump" ? endAt(p, p[side]) : value(t);
      };

      // Each stretch between special points is sampled on its own, starting
      // and ending at its limits there.
      const ends = [from, ...inside.map((p) => p.at), to];
      for (let s = 0; s + 1 < ends.length; s++) {
        const [lo, hi] = [ends[s]!, ends[s + 1]!];
        const startLimit =
          s === 0
            ? endOfRange(lo, "right")
            : endAt(inside[s - 1]!, inside[s - 1]!.right);
        const endLimit =
          s + 1 === ends.length - 1
            ? endOfRange(hi, "left")
            : endAt(inside[s]!, inside[s]!.left);
        const sampledAt: number[] = [];
        for (let k = Math.floor(lo / step) + 1; k * step < hi; k++) {
          sampledAt.push(k * step);
        }
        const known = new Set(sampledAt);
        const extra = [...more, ...corners].filter(
          (t) => t > lo && t < hi && !known.has(t),
        );
        if (extra.length > 0) sampledAt.push(...extra);
        if (extra.length > 0) sampledAt.sort((a, b) => a - b);
        let inner = sampledAt.map((t): CurvePoint => ({ t, v: f(t) }));
        // Beside a pole the values can overflow before they reach it, as
        // 2^(1/x) does for x under 1/1024: those samples are the curve still
        // climbing toward the pole, not a gap in it.
        const overflowing = (limit: Limit) => (p: CurvePoint) =>
          limit !== undefined && !Number.isFinite(limit) && p.v === limit;
        const fromStart = inner.findIndex((p) => !overflowing(startLimit)(p));
        inner = inner.slice(fromStart === -1 ? inner.length : fromStart);
        while (inner.length > 0 && overflowing(endLimit)(inner.at(-1)!)) {
          inner.pop();
        }
        const samples: CurvePoint[] = [
          { t: lo, v: startLimit ?? NaN },
          ...inner.map(({ t, v }) => ({ t, v: Number.isFinite(v) ? v : NaN })),
          { t: hi, v: endLimit ?? NaN },
        ];
        sampleStretch(samples, unsolved.length > 0);
      }
    }

    /**
     * Cuts samples into pieces wherever the curve breaks between them.
     *
     * @param isSearched - Whether to look for places where its cases change,
     *   which are otherwise known already.
     */
    function sampleStretch(
      samples: readonly CurvePoint[],
      isSearched: boolean,
    ) {
      let piece: CurvePoint[] = [];
      const finish = () => {
        if (piece.length > 0) pieces.push(piece);
        piece = [];
      };
      /** Ends the piece at a pole at `t`, and starts the next one there. */
      const breakAt = (t: number, before: number, after: number) => {
        piece.push({ t, v: Math.sign(before) * Infinity });
        finish();
        piece.push({ t, v: Math.sign(after) * Infinity });
      };
      /** Whether `v` is far past `near`, as a curve is close to a pole. */
      const huge = (v: number, near: number) =>
        Math.abs(v) > poleGrowth * Math.max(1, Math.abs(near));
      const magnitude = (i: number) => Math.abs(samples[i]?.v ?? NaN);
      /**
       * Whether samples i − 1 and i are at the top of a peak in size,
       * together or either one alone, where a pole may be between them.
       */
      const peak = (i: number) =>
        (magnitude(i - 1) > magnitude(i - 2) &&
          magnitude(i) > magnitude(i + 1)) ||
        (magnitude(i - 1) > magnitude(i - 2) &&
          magnitude(i - 1) > magnitude(i)) ||
        (magnitude(i) > magnitude(i - 1) && magnitude(i) > magnitude(i + 1));

      for (let i = 0; i < samples.length; i++) {
        const here = samples[i]!;
        const before = samples[i - 1];
        const defined = !Number.isNaN(here.v);
        const wasDefined = before !== undefined && !Number.isNaN(before.v);
        if (!defined) {
          // Follow the curve to where it stops, which may be a pole.
          if (wasDefined && Number.isFinite(before.v)) {
            const last = lastDefined(before.t, here.t);
            if (huge(last.v, before.v)) {
              piece.push({ t: last.t, v: Math.sign(last.v) * Infinity });
            } else piece.push(last);
          }
          finish();
          continue;
        }
        if (before && !wasDefined && Number.isFinite(here.v)) {
          const first = lastDefined(here.t, before.t);
          if (huge(first.v, here.v)) {
            piece.push({ t: first.t, v: Math.sign(first.v) * Infinity });
          } else piece.push(first);
        } else if (
          wasDefined &&
          Number.isFinite(before.v) &&
          Number.isFinite(here.v)
        ) {
          const pole =
            Math.sign(before.v) * Math.sign(here.v) < 0
              ? poleAcross(before, here)
              : peak(i)
                ? poleWithin(before, here)
                : undefined;
          if (pole !== undefined) breakAt(pole, before.v, here.v);
          else if (isSearched) {
            // The ends of the stretch are limits, not in either case.
            const inset = (here.t - before.t) * 1e-9;
            const [a, b] = [before.t, here.t];
            const change = caseChange(
              i === 1 ? a + inset : a,
              i === samples.length - 1 ? b - inset : b,
            );
            if (change && !same(change[0].v, change[1].v)) {
              piece.push(change[0]);
              finish();
              piece.push(change[1]);
            }
          }
        }
        piece.push(here);
      }
      finish();
    }

    return { pieces, bands: found.bands, holes, dots, asymptotes };
  };
}

/** The range given for a curve's variable. */
export function rangeOf(
  ranges: Readonly<Record<string, readonly [number, number]>>,
  variable: string,
): readonly [number, number] {
  const range = ranges[variable];
  if (!range) throw new TypeError(`The curve needs a range for ${variable}.`);
  return range;
}

/** `f`, with no value (NaN) where any of `where` doesn't hold. */
function restricted(
  f: (t: number) => number,
  where: readonly Condition[],
  scope: Scope,
  variables: readonly string[],
): (t: number) => number {
  if (where.length === 0) return f;
  const tests = where.map((r) => compileHolds(r, scope, variables));
  return (t) => (tests.every((test) => test(t) === true) ? f(t) : NaN);
}
