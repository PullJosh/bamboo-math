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
 * A limit is a number, `±Infinity` where the curve runs off, or `undefined`
 * where it has no values on that side.
 */
export type Limit = number | undefined;

/**
 * A `SpecialPoint` is a place where a curve breaks, starts or stops, such as
 * the endpoint of `√x` at `0`. You get them from {@link specialPoints}.
 *
 * To tell what happens there, check `kind` first. The other properties give the
 * position, the curve's value, and what it approaches from each side.
 */
export interface SpecialPoint {
  /**
   * What happens to the curve here:
   *
   * - `hole`: a single missing point. The curve approaches the same finite value
   *   from both sides, as `x²/x` does at `0`.
   * - `pole`: the curve runs off to ±∞ on at least one side, as `1/x` does at
   *   `0`.
   * - `jump`: the curve approaches a different finite value from each side, as
   *   `|x|/x` does at `0`. It's also a jump when both sides approach the same
   *   value but the curve has another one at the point.
   * - `edge`: the curve starts or stops, as `√x` does at `0`. The endpoint is
   *   part of the curve when `value` is set.
   * - `isolated`: a single point, with no curve on either side.
   */
  readonly kind: "hole" | "pole" | "jump" | "edge" | "isolated";
  /** The value of the curve's variable here, as an ordinary number. */
  readonly at: number;
  /** The same position as exact math, such as `π/2`, to show to a reader. */
  readonly exact: Node;
  /**
   * The curve's value at the point, or `undefined` if it has none, as at a hole.
   */
  readonly value: number | undefined;
  /**
   * What the curve approaches from below, where the variable is a little less
   * than `at`.
   */
  readonly left: Limit;
  /**
   * What the curve approaches from above, where the variable is a little more
   * than `at`.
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
 * Finds the places where a curve breaks, starts or stops, such as the
 * asymptote of `1/x` at `0` or the endpoint of `√x` at `0`.
 *
 * Use it to describe a curve or to label those places. You don't need it to
 * draw one: {@link compileCurve} already cuts the curve at these points.
 *
 * Each result has an exact position, a `kind` such as `"hole"` or `"pole"`, and
 * what the curve approaches from each side. Places where the curve carries on
 * unbroken are left out.
 *
 * The points come from solving for where the expression stops having a value
 * (see {@link restrictions}), so `tan x` gives a pole at every `π/2 + kπ` in
 * the range. They also come from where a piecewise function changes case: one
 * that's `x` for `x < 1` and `3` for `x ≥ 1` has a jump at `1`.
 *
 * @param node - The expression that gives the curve's height, such as `1/x` for
 *   the curve `y = 1/x`.
 * @param scope - The values of any other symbols and functions in the
 *   expression, such as `{ a: 2 }`. Pass `{}` if there are none.
 * @param variable - The name of the variable that runs along the curve, usually
 *   `"x"`.
 * @param from - The lowest value of the variable to look at. A point exactly
 *   here is included.
 * @param to - The highest value of the variable to look at. A point exactly
 *   here is included.
 *
 * @returns The `points`, in increasing order, and `unsolved`, which is usually
 * empty. It holds the conditions for the expression to have a value, such as
 * `cos(x³) ≠ 0`, that couldn't be solved or that have too many solutions in the
 * range to list. The curve may have more special points where one of those stops
 * holding, which you can only find by sampling, as {@link compileCurve} does.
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
 * A `CurvePoint` is one point of a curve that's ready to draw. For `y` as a
 * function of `x`, plot it at `(t, v)`. You get them from {@link compileCurve}.
 */
export interface CurvePoint {
  /** The value of the curve's variable, usually the x-coordinate. */
  readonly t: number;
  /**
   * The curve's value at `t`, usually the y-coordinate. Where a piece ends at a
   * vertical asymptote, this is `Infinity` or `-Infinity`, so cut it off at the
   * edge of your graph before drawing.
   */
  readonly v: number;
}

export type { BandPoint };

/** Options for {@link compileCurve}. */
export interface CurveOptions {
  /**
   * Conditions that limit where the curve is drawn, such as `x < 0` for only the
   * part left of `0`. The curve is cut off exactly where one stops holding. All of
   * them have to hold. To draw a {@link DenseBranch}, pass the `where` that
   * {@link denseBranches} returns with it.
   */
  readonly where?: readonly Condition[];
}

/**
 * A `CurveSample` holds everything you need to draw a curve over some range.
 * You get one from the function that {@link compileCurve} returns.
 *
 * Draw a line through the points of each of the `pieces`. For most curves, such
 * as `y = x²`, that's all there is. The other lists are for curves that break or
 * wave very fast, and are empty otherwise.
 */
export interface CurveSample {
  /**
   * The unbroken parts of the curve, in order. Draw each as one line through its
   * points, and don't join one piece to the next.
   */
  readonly pieces: readonly (readonly CurvePoint[])[];
  /**
   * The stretches where the curve goes up and down too fast for its points to
   * show, in order, as `cos(2^x)` does once `x` is large enough. The waves there
   * are closer together than the width of a line, so fill the space between each
   * place's `low` and `high`. The other lists leave these stretches out.
   */
  readonly bands: readonly (readonly BandPoint[])[];
  /**
   * Single points missing from the curve, such as the one in `x²/x` at `0`, and
   * ends that the curve approaches but doesn't reach. Usually drawn as open
   * circles.
   */
  readonly holes: readonly CurvePoint[];
  /**
   * Points where the curve ends and has a value, such as `(0, 0)` on `√x`, and
   * single points that stand apart from the rest. Usually drawn as filled dots.
   */
  readonly dots: readonly CurvePoint[];
  /**
   * Where to draw vertical asymptotes, as values of the curve's variable. Only
   * proven ones are listed: their position was solved exactly, and the curve's run
   * to ±∞ was worked out by the rules of limits. Where the curve only seems to run
   * off, it's still cut into pieces, but there's no asymptote here.
   */
  readonly asymptotes: readonly number[];
}

/** How far a value must grow, past its neighbours, to count as a pole. */
const poleGrowth = 1e6;

/**
 * Turns an expression such as `x²` or `1/x` into points you can draw as a
 * curve. It cuts the curve where it breaks, so you never join the two halves
 * of `1/x` with a line.
 *
 * Call `compileCurve` once per expression. It returns a function that you call
 * with the range that's in view and the distance between points, as in
 * `sample({ x: [-5, 5] }, 0.01)`. Call that again whenever the view changes, as
 * when someone pans or zooms: the slow part, solving for where the curve
 * breaks, is mostly done already.
 *
 * You get back a {@link CurveSample}. Its `pieces` are lists of points, and
 * drawing a line through each one draws the curve. It also lists what a graph
 * usually marks: holes, endpoints and vertical asymptotes.
 *
 * Each piece ends exactly where the curve does, however far apart the points
 * are. `√x` starts at `(0, 0)`, `1/x` runs to ±∞ on each side of `0`, and
 * `sin x / sin x` has a hole at every multiple of π. A piecewise function is
 * also cut where it jumps from one case to the next.
 *
 * **Curves that wave too fast.** `cos(2^x)` soon goes up and down more often
 * than there are points to show it, and joining the points would draw a false
 * pattern. Where a curve turns more than about once every two steps, that
 * stretch is left out of `pieces` and given in `bands`, as the lowest and
 * highest values to fill between.
 *
 * **Breaks that can't be solved for.** Some breaks have no exact solution that
 * Bamboo can find, or there are too many in the range to list. They're searched
 * for between the points instead. This finds where a curve stops, and the poles
 * (places it runs off to ±∞) of `tan(x³)` and `1/sin²(x³)`. It can miss a hole,
 * or a pole that grows as slowly as a logarithm's. A pole found this way breaks
 * the curve but isn't listed as an asymptote, since its place is an estimate.
 *
 * A power such as `(−2)^x` has points but no unbroken curve, so it needs
 * {@link denseBranches} first. For an equation that isn't solved for `y`, such
 * as `x³ + y³ = 3xy`, use {@link compileRegion}.
 *
 * @param node - The expression that gives the curve's height, such as `x²` for
 *   the curve `y = x²`. Pass only the expression, not the equation.
 *   Build it with functions such as `power` from `@bamboo-math/structs`, or
 *   parse math that someone typed.
 * @param scope - The values of any other symbols and functions in the
 *   expression, such as `{ a: 2 }` for `ax²`. Pass `{}` if there are none. The
 *   curve is empty where a symbol has no value.
 * @param variable - The name of the variable that runs along the curve, usually
 *   `"x"`.
 * @param options - Extra settings, which most curves don't need.
 *
 * @returns A function that takes two arguments:
 *
 * - `ranges`: the lowest and highest value of the variable, under its name, as
 *   in `{ x: [-5, 5] }`. It throws a `TypeError` if the variable is missing.
 * - `step`: the distance between points, in the variable's units. A little less
 *   than the width of a pixel gives a smooth line. There are points at every
 *   multiple of `step`, at both ends of the range, and at a few more places
 *   where the curve turns sharply.
 *
 * @example
 * ```ts
 * import { compileCurve } from "@bamboo-math/compute";
 * import { divide } from "@bamboo-math/structs";
 *
 * const sample = compileCurve(divide(1, "x"), {}, "x");
 * const { pieces, asymptotes } = sample({ x: [-2, 2] }, 0.1);
 * pieces.length; // → 2, one on each side of 0
 * pieces[0]?.[0]; // → { t: -2, v: -0.5 }
 * pieces[0]?.at(-1); // → { t: 0, v: -Infinity }
 * asymptotes; // → [0]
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
