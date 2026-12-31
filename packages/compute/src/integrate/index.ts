import {
  children,
  constants,
  equals,
  freeSymbols,
  integer,
  keyOf,
  substitute,
  symbol,
  symbolKey,
  toNode,
  type Integral,
  type Node,
  type NodeLike,
  type SymbolNode,
} from "@bamboo-math/structs";
import { sum } from "../building.js";
import { casesIn } from "../cases.js";
import * as Q from "../q.js";
import { carryOut } from "../differentiate.js";
import { evaluateExact, exactlyWritten } from "../exact.js";
import {
  approximateOf,
  compileFloat,
  compileFloatOf,
  evaluateFloat,
} from "../float.js";
import { inline } from "../inline.js";
import { isOverIndex } from "../overIndex.js";
import { tidied } from "../likeTerms.js";
import { findLimit } from "../limit.js";
import { negated } from "../output.js";
import { takenApart, type Pieces } from "../pieces.js";
import type { Scope } from "../scope.js";
import { boundarySets, specialPoints } from "../curve.js";
import { holds } from "../holds.js";
import { restrictions } from "../restrictions.js";
import { elementsBetween, type SetElement } from "../solveSet.js";
import { rewriteBottomUp } from "../walk.js";
import { antiderivative } from "./antiderivative.js";
import { continuousValue } from "./continuity.js";
import {
  add,
  cells,
  improperQuadrature,
  quadratureBetween,
  type Stretch,
} from "./numeric.js";
import { presented } from "./present.js";

// Integrating: an antiderivative by the methods of a calculus course, and a
// definite integral from it by the fundamental theorem, with limits at the
// ends and at every break in between. A definite integral with no
// antiderivative to be found is estimated numerically instead.

/**
 * Explains why {@link integrate} found no answer. The `kind` tells you which
 * reason it is:
 *
 * - `noAntiderivative`: no formula for the integral was found. Some have none,
 *   such as `e^(x²)`. You get this when there are no bounds, or when the bounds
 *   aren't numbers. With numbers as bounds, the integral is estimated instead.
 *   It's also what you get for a piecewise function without bounds.
 * - `diverges`: the area is infinite, as it is under `1/x` from `0` to `1`.
 * - `noValue`: the expression has no value in part of the range, as `√x` has
 *   none from `−2` to `−1`, or as a piecewise function has none where no case
 *   applies.
 * - `unknown`: it couldn't be worked out. For example, a bound has no value, an
 *   integral that reaches infinity has no formula to work from, or it can't
 *   tell where the cases of a piecewise function change.
 */
export type IntegralProblem =
  | { readonly kind: "noAntiderivative" }
  | { readonly kind: "diverges" }
  | { readonly kind: "noValue" }
  | { readonly kind: "unknown" };

/**
 * An `IntegralResult` is what {@link integrate} returns: either the integral,
 * as `value`, or a `problem` that says why it couldn't be found. Check
 * `problem` first.
 *
 * `value` is a struct, not a JavaScript number. What it holds depends on
 * whether you gave bounds:
 *
 * - Without bounds, it's a formula plus a constant, such as `x³/3 + C`. The
 *   constant is also given separately as `constant`, so you can find it in the
 *   formula.
 * - With bounds, it's a value, such as `1/3` or `ln 2`. If it had to be
 *   estimated, it's an approximate number.
 */
export type IntegralResult =
  | {
      /**
       * The integral, as a struct. Without bounds it's a formula, such as
       * `x³/3 + C`. With bounds it's a value, exact where possible, such as
       * `1/3` or `ln 2`, and otherwise an approximate number.
       */
      readonly value: Node;
      /**
       * The constant that was added to `value`. It's `C`, or `C₁`, `C₂` and so
       * on if the expression or the scope already uses `C`. It's missing when
       * you gave bounds, or set the `constant` option to `false`.
       */
      readonly constant?: SymbolNode;
      readonly problem?: undefined;
    }
  | {
      readonly value?: undefined;
      readonly constant?: undefined;
      /** Why there's no value. */
      readonly problem: IntegralProblem;
    };

/**
 * These options tell {@link integrate} where to start and stop, and what other
 * letters stand for. Give `from` and `to` for the area between two points, or
 * leave both out for a formula.
 */
export interface IntegrateOptions {
  /**
   * Where to start integrating, such as `0`. It can also be an expression, or
   * `−∞`, written `negate(constants.infinity)`. It only has an effect together
   * with `to`. If you pass an integral that has its own bounds, those are used
   * instead.
   */
  readonly from?: NodeLike;
  /**
   * Where to stop integrating, such as `1`. It can also be an expression, or
   * `∞`, written `constants.infinity`. It only has an effect together with
   * `from`.
   */
  readonly to?: NodeLike;
  /**
   * Whether to add a constant to the formula, as in `x³/3 + C`. Set it to
   * `false` to get just `x³/3`. With bounds, there's never a constant.
   *
   * @defaultValue `true`
   */
  readonly constant?: boolean;
  /**
   * The values of any other letters in the expression, and the definitions of
   * any functions, such as `{ a: 3 }`.
   */
  readonly scope?: Scope;
}

/**
 * Finds the integral of an expression. Without bounds, you get a formula: `x²`
 * gives `x³/3 + C`. With bounds, you get a value: `x²` from `0` to `1` gives
 * `1/3`.
 *
 * **Without bounds** (an indefinite integral), it uses the methods from a
 * calculus course: known integrals, substitution, integration by parts, partial
 * fractions and powers of trig functions. Each answer is checked by
 * differentiating it, so it may fail to find a formula, but it won't give you a
 * wrong one. `1/x` gives `ln|x| + C`.
 *
 * **With bounds** (a definite integral), pass `from` and `to` in the options.
 * The answer is exact if it can find a formula. If not, it estimates the
 * integral and gives you an approximate number, as long as the range is finite
 * and the expression doesn't go to infinity in it.
 *
 * Bounds can be infinite, and the expression can go to infinity between them.
 * If the area is still finite, you get its value: `1/x²` from `1` to `∞` gives
 * `1`. If it isn't, you get a `diverges` problem.
 *
 * A piecewise function can only be integrated with bounds. Each case is
 * integrated over the part of the range where it applies.
 *
 * @param node - The expression to integrate, as a struct (an object that
 *   describes what math means).
 * @param variable - The variable to integrate with respect to, usually as its
 *   name. It's the `x` in `dx`.
 * @param options - The bounds, if there are any, and the values of other
 *   letters.
 * @returns The integral as `value`, or a `problem`. Check `problem` first.
 *
 * @example
 * ```ts
 * import { integrate } from "@bamboo-math/compute";
 * import { power } from "@bamboo-math/structs";
 *
 * // x²
 * integrate(power("x", 2), "x");
 * // → { value: x³/3 + C, constant: C }
 * integrate(power("x", 2), "x", { constant: false }); // → { value: x³/3 }
 * integrate(power("x", 2), "x", { from: 0, to: 1 }); // → { value: 1/3 }
 * ```
 */
export function integrate(
  node: Node,
  variable: SymbolNode | string,
  options?: IntegrateOptions,
): IntegralResult;
/**
 * Works out an integral that's already written as one, such as `∫₀¹ x² dx`. Use
 * this when someone has typed the integral notation themselves. The variable
 * comes from the integral, and so do the bounds, if it has them.
 *
 * @param written - The integral, as a struct. You can build one with `integral`
 *   from `@bamboo-math/structs`.
 * @param options - Usually just `scope`, with the values of other letters.
 *   `from` and `to` are used only if the integral has no bounds of its own.
 * @returns The integral as `value`, or a `problem`. Check `problem` first.
 */
export function integrate(
  written: Integral,
  options?: IntegrateOptions,
): IntegralResult;
export function integrate(
  node: Node,
  variableOrOptions?: SymbolNode | string | IntegrateOptions,
  maybeOptions: IntegrateOptions = {},
): IntegralResult {
  if (
    node.kind === "integral" &&
    (variableOrOptions === undefined ||
      (typeof variableOrOptions === "object" && !("kind" in variableOrOptions)))
  ) {
    const options = (variableOrOptions as IntegrateOptions | undefined) ?? {};
    return integrate(node.body, node.variable, {
      ...options,
      ...(node.bounds && { from: node.bounds.lower, to: node.bounds.upper }),
    });
  }
  const x =
    typeof variableOrOptions === "string"
      ? symbol(variableOrOptions)
      : (variableOrOptions as SymbolNode);
  const options = maybeOptions;
  const scope = options.scope ?? {};
  const f = prepared(node, x, scope);
  if (f === undefined) return { problem: { kind: "unknown" } };
  if ("problem" in f) return f;

  if (options.from === undefined || options.to === undefined) {
    const F = casesIn(f.node, symbolKey(x))
      ? undefined
      : antiderivative(f.node, x);
    if (F === undefined) return { problem: { kind: "noAntiderivative" } };
    if (options.constant === false) return { value: F };
    const constant = freshConstant([node, F], x, scope);
    return { value: sum(F, constant), constant };
  }
  const [from, to] = [toNode(options.from), toNode(options.to)];
  const found = definite(f.node, x, from, to, scope);
  if (!found.problem) return found;
  // An antiderivative for every value of the parameters may have none at
  // some, as sin(xy)/x for cos(xy) at x = 0. There, the integrand with the
  // parameters' values put in may have one.
  const numbered = withNumbers(f.node, x, scope);
  if (numbered === f.node) return found;
  const again = definite(numbered, x, from, to, scope);
  return again.problem ? found : again;
}

/**
 * `node` with each symbol other than `x` that `scope` gives a number put in
 * as that number, where it's a rational with a small denominator, as the
 * floats a graph samples usually are. `node` itself when there's none.
 */
function withNumbers(node: Node, x: SymbolNode, scope: Scope): Node {
  let out = node;
  for (const s of freeSymbols(node)) {
    if (equals(s, x)) continue;
    const value = scope[symbolKey(s)];
    if (typeof value !== "number") continue;
    const q = smallRational(value);
    if (q) out = substitute(out, s, Q.toRational(q));
  }
  if (out === node) return node;
  try {
    return tidied(carryOut(out));
  } catch {
    return node;
  }
}

/** The largest denominator {@link smallRational} looks for. */
const largestDenominator = 1000;

/** `value` as a rational with a denominator up to 1000, if it's one. */
function smallRational(value: number): Q.Q | undefined {
  if (!Number.isFinite(value)) return undefined;
  for (let d = 1; d <= largestDenominator; d++) {
    const n = Math.round(value * d);
    if (n / d === value && Number.isSafeInteger(n)) {
      return Q.q(BigInt(n), BigInt(d));
    }
  }
  return undefined;
}

/**
 * The integrand with its definitions written out and the derivatives and
 * integrals written in it carried out, or the problem with an integral in
 * it. Nothing when it can't be written out.
 */
function prepared(
  node: Node,
  x: SymbolNode,
  scope: Scope,
): { node: Node } | { problem: IntegralProblem } | undefined {
  let problem: IntegralProblem | undefined;
  // Inner integrals first, each with its own variable hidden from the scope.
  const inner = rewriteBottomUp(node, (n) => {
    if (n.kind !== "integral" || problem) return n;
    const found = integrate(n, { scope, constant: false });
    if (found.problem) problem = found.problem;
    return found.value ?? n;
  });
  if (problem) return { problem };
  const written = inline(inner, scope, [symbolKey(x)]);
  if (!written) return undefined;
  // One too long to write out may break somewhere that can't be seen.
  if (hasIndexed(written, x)) return undefined;
  try {
    return { node: carryOut(written) };
  } catch (error) {
    if (error instanceof TypeError) return undefined;
    throw error;
  }
}

/** Whether a sum or a product over an index has `x` in it, anywhere in `node`. */
const hasIndexed = (node: Node, x: SymbolNode): boolean =>
  (isOverIndex(node) && freeSymbols(node).some((s) => equals(s, x))) ||
  children(node).some(([child]) => hasIndexed(child, x));

/** `C`, or the first of `C₁`, `C₂`, … not in `nodes`, the variable or the scope. */
function freshConstant(
  nodes: readonly Node[],
  x: SymbolNode,
  scope: Scope,
): SymbolNode {
  const taken = [x, ...nodes.flatMap((n) => freeSymbols(n))];
  const free = (c: SymbolNode) =>
    !taken.some((s) => equals(s, c)) && scope[symbolKey(c)] === undefined;
  if (free(symbol("C"))) return symbol("C");
  for (let n = 1; ; n++) {
    const c = symbol("C", integer(n));
    if (free(c)) return c;
  }
}

/**
 * For `compileFloat`: the definite integral of `body` in `x` as a function
 * of its bounds, with the symbolic work done once. The `outer` variables,
 * those `compileFloat` is given, may be in `body` too, as x is in
 * ∫ cos(xy) dy; each call gives their values, in that order, after the
 * bounds. An antiderivative and the integrand are found and compiled once,
 * with every place either might break, as exact sets over the whole line,
 * such as `{0}` or `{π/2 + kπ | k ∈ ℤ}`. Each call is `F(b) − F(a)`, added
 * up piece by piece across breaks with F's limit from inside each piece at
 * a break, or where there's no antiderivative, numeric quadrature between
 * the integrand's breaks, which copes with an end where it runs off, as
 * 1/√t does at 0, and with an infinite bound. Limits at breaks are worked
 * out once each, by the integrand's value there where it's plainly
 * continuous. Where the integrand has no outer variables, its integral is
 * kept in cells, so that a call over a long stretch is quick.
 *
 * A call gives `NaN`, no value, where a limit is infinite or has none, or
 * the integral diverges. It gives `undefined` where it can't be trusted: too
 * many breaks between the bounds to list, a limit that can't be found, or a
 * break an outer variable moves to where its limit would have to be found
 * anew. `integrate` should be asked there. The whole function is
 * `undefined` when where it might break can't be solved.
 */
export function integralBetween(
  body: Node,
  x: SymbolNode,
  scope: Scope,
  outer: readonly string[] = [],
):
  | ((a: number, b: number, values?: readonly number[]) => number | undefined)
  | undefined {
  // The outer variables are hidden from the scope, as a compiled function's
  // are, so a value it gives one isn't written in.
  const hidden = Object.fromEntries(
    Object.entries(scope).filter(([key]) => !outer.includes(key)),
  );
  const f = prepared(body, x, hidden);
  if (f === undefined || "problem" in f) return undefined;
  const name = symbolKey(x);
  if (casesIn(f.node, name)) {
    const pieces = takenApart(f.node, name);
    return pieces && casesBetween(pieces, x, hidden, outer);
  }
  const F = antiderivative(f.node, x);
  const mentions = (n: Node) => {
    const names = freeSymbols(n).map(symbolKey);
    return outer.filter((o) => names.includes(o));
  };
  // The outer variables the integrand or its antiderivative depend on, such
  // as x in ∫ cos(xy) dy: given at each call, after the bounds.
  const varying = outer.filter((o) =>
    [f.node, ...(F ? [F] : [])].some((n) => mentions(n).includes(o)),
  );
  const scopeWith = (values: readonly number[] | undefined): Scope =>
    varying.length === 0
      ? hidden
      : {
          ...hidden,
          ...Object.fromEntries(
            varying.map((o) => [o, values?.[outer.lastIndexOf(o)] ?? NaN]),
          ),
        };

  // Where a restriction starts or stops holding is where each might break,
  // as special points are found, though some of these may not break at all.
  // One that only the outer variables are in, as x ≠ 0 in sin(xy)/x, holds
  // or doesn't at each call.
  const breaksOf = (n: Node) => {
    const breaks: ((lo: number, hi: number, here: Scope) => Listed)[] = [];
    const conditions: Node[] = [];
    for (const restriction of restrictions(n, hidden, name)) {
      const inX = freeSymbols(restriction).some((s) => equals(s, x));
      if (!inX && mentions(restriction).length > 0) {
        conditions.push(restriction);
        continue;
      }
      const sets = boundarySets(restriction, name);
      if (sets === undefined) return undefined;
      breaks.push(
        ...sets.map(({ set }) =>
          listedBetween(set, hidden, mentions(set).length > 0),
        ),
      );
    }
    return { breaks, conditions };
  };
  const own = breaksOf(f.node);
  if (own === undefined) return undefined;
  const ofF = F && breaksOf(F);

  // A limit at a break, from one side: worked out once for each when the
  // integrand doesn't vary, and at each call when it does. Where the break
  // is a number floats hold exactly and the function is continuous there,
  // its value is its limit, which is quicker to find than by the rules.
  const remembered = new Map<string, Limit>();
  const limitOf = (
    n: Node,
    at: Node,
    side: "left" | "right",
    here: Scope,
    inside: number,
    probe: (t: number) => number,
  ): Limit => {
    const key = `${n === F ? "F" : "f"} ${side} ${keyOf(at)}`;
    const known = varying.length === 0 ? remembered.get(key) : undefined;
    if (known !== undefined) return known;
    let found: Limit | undefined;
    const point = heldExactly(at);
    if (point !== undefined && Number.isFinite(probe(inside))) {
      found = continuousValue(n, name, point, here);
    }
    // The rules take a while, so they're asked only where what they find
    // is remembered: where the integrand doesn't vary.
    if (found === undefined && varying.length > 0) return "unknown";
    if (found === undefined) {
      const limit = findLimit(n, x, at, { side, scope: here });
      if (limit.value === undefined) {
        found = limit.problem.kind === "noValue" ? "none" : "unknown";
      } else if (isInfinite(limit.value)) found = "infinite";
      else {
        const value = evaluateFloat(limit.value, here);
        found = Number.isFinite(value) ? value : "unknown";
      }
    }
    if (varying.length === 0) remembered.set(key, found);
    return found;
  };

  const variables = [name, ...varying];
  const gOf = compileFloatOf(f.node, hidden, variables);
  const GOf = F && compileFloatOf(F, hidden, variables);
  /** `h` as a function of the variable alone, with the others' values. */
  const alone = (
    h: (values: readonly number[]) => number,
    rest: readonly number[],
  ) => {
    const values = [0, ...rest];
    return (t: number) => {
      values[0] = t;
      return h(values);
    };
  };
  const given = varying.map((o) => outer.indexOf(o));

  /** The breaks from `lo` to `hi`, in order, or nothing if not all listed. */
  const pointsIn = (
    lists: readonly ((lo: number, hi: number, here: Scope) => Listed)[],
    lo: number,
    hi: number,
    here: Scope,
  ): SetElement[] | undefined => {
    const found = lists.map((between) => between(lo, hi, here));
    if (!found.every((listed) => listed.all)) return undefined;
    return found
      .flatMap((listed) => listed.elements)
      .sort((p, q) => p.at - q.at)
      .filter((p, i, all) => i === 0 || p.at !== all[i - 1]!.at);
  };

  /**
   * By the theorem, piece by piece from `lo` to `hi`, either of which may
   * be infinite: F from inside each piece at its ends, its limit at a break
   * or an infinite end, and its value at a bound that isn't one. `diverges`
   * where a limit is infinite.
   */
  const theorem = (
    lo: number,
    hi: number,
    here: Scope,
    G: (t: number) => number,
  ): Stretch | "diverges" => {
    const points = pointsIn([...own.breaks, ...ofF!.breaks], lo, hi, here);
    if (points === undefined) return "unknown";
    let total = 0;
    const take = (
      at: Node,
      side: "left" | "right",
      sign: number,
      inside: number,
    ) => {
      const limit = limitOf(F!, at, side, here, inside, G);
      if (limit === "infinite") return "diverges";
      if (typeof limit !== "number") return "unknown";
      total += sign * limit;
      return undefined;
    };
    const ats = [lo, ...points.map((p) => p.at), hi];
    for (const [i, { at, exact }] of points.entries()) {
      for (const [side, sign] of [
        ["left", 1],
        ["right", -1],
      ] as const) {
        if (side === "left" ? at <= lo : at >= hi) continue;
        const beside = side === "left" ? ats[i]! : ats[i + 2]!;
        const stop = take(exact, side, sign, between(at, beside));
        if (stop) return stop;
      }
    }
    const ends = [
      { at: lo, side: "right", sign: -1, bound: negated(constants.infinity) },
      { at: hi, side: "left", sign: 1, bound: constants.infinity },
    ] as const;
    for (const { at, side, sign, bound } of ends) {
      if (points.some((p) => p.at === at)) continue;
      if (Number.isFinite(at)) total += sign * G(at);
      else {
        const stop = take(bound, side, sign, NaN);
        if (stop) return stop;
      }
    }
    return Number.isFinite(total) ? total : "unknown";
  };

  /**
   * Numerically from `from` to `to`, either of which may be infinite, piece
   * by piece between the integrand's own breaks: none where it has no value
   * inside a piece. Beside a break or out to infinity, it may be
   * integrable, as 1/√t is at 0, or not, as 1/t isn't, and there's taken to
   * be none where quadrature can't settle on a value.
   */
  const stretch = (
    from: number,
    to: number,
    here: Scope,
    g: (t: number) => number,
  ): Stretch => {
    if (from === to) return 0;
    const points = pointsIn(own.breaks, from, to, here);
    if (points === undefined) return "unknown";
    const ends = [from, ...points.map((p) => p.at), to];
    let total = 0;
    for (let i = 0; i + 1 < ends.length; i++) {
      const [start, stop] = [ends[i]!, ends[i + 1]!];
      if (start === stop) continue;
      if (!Number.isFinite(g(between(start, stop)))) return "noValue";
      const improper =
        !Number.isFinite(start) ||
        !Number.isFinite(stop) ||
        points.some((p) => p.at === start || p.at === stop);
      const value = improper
        ? improperQuadrature(g, start, stop)
        : quadratureBetween(g, start, stop);
      // `integrate` would find no more.
      if (value === undefined) return "noValue";
      total += value;
    }
    return total;
  };
  // An integrand that doesn't vary is integrated over cells it remembers.
  const g0 = alone(gOf, []);
  const fixed =
    varying.length === 0
      ? cells((from, to) => stretch(from, to, hidden, g0))
      : undefined;
  const numeric = (lo: number, hi: number, here: Scope, g: typeof g0) =>
    fixed ? fixed(lo, hi) : stretch(lo, hi, here, g);

  // An infinite bound, when the integrand doesn't vary: the integral to a
  // finite anchor, and from it on, which is found once for each anchor.
  const tails = new Map<string, Stretch>();
  const tail = (anchor: number, upward: boolean): Stretch => {
    const key = `${upward ? "+" : "-"}${anchor}`;
    let found = tails.get(key);
    if (found === undefined) {
      const infinity = upward
        ? constants.infinity
        : negated(constants.infinity);
      const result = upward
        ? definite(f.node, x, toNode(anchor), infinity, hidden)
        : definite(f.node, x, infinity, toNode(anchor), hidden);
      found = result.value
        ? evaluateFloat(result.value, hidden)
        : result.problem.kind === "unknown" ||
            result.problem.kind === "noAntiderivative"
          ? "unknown"
          : "noValue";
      if (typeof found === "number" && !Number.isFinite(found)) {
        found = "unknown";
      }
      if (tails.size > 64) tails.clear();
      tails.set(key, found);
    }
    return found;
  };
  /** A tail found from an anchor beyond `from` on its side, if there's one. */
  const anchored = (from: number, upward: boolean): Stretch => {
    let best: number | undefined;
    for (const [key, value] of tails) {
      if (typeof value !== "number" || (key[0] === "+") !== upward) continue;
      const at = Number(key.slice(1));
      const beyond = upward ? at >= from : at <= from;
      if (
        beyond &&
        (best === undefined || Math.abs(at - from) < Math.abs(best - from))
      ) {
        best = at;
      }
    }
    if (best === undefined) return tail(from, upward);
    const near = upward
      ? numericOrTheorem(from, best, hidden)
      : numericOrTheorem(best, from, hidden);
    return add(near, tail(best, upward));
  };

  /** From `lo` to `hi`: by the theorem where it can, else numerically. */
  const numericOrTheorem = (
    lo: number,
    hi: number,
    here: Scope,
    rest: readonly number[] = [],
  ): Stretch => {
    const g = rest.length === 0 ? g0 : alone(gOf, rest);
    const usable = GOf && ofF!.conditions.every((c) => holds(c, here) === true);
    if (usable) {
      const G = alone(GOf, rest);
      const found = theorem(lo, hi, here, G);
      if (found === "diverges") return "noValue";
      if (typeof found === "number") return found;
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      return stretch(lo, hi, here, g);
    }
    return numeric(lo, hi, here, g);
  };

  return (a, b, values) => {
    if (Number.isNaN(a) || Number.isNaN(b)) return undefined;
    if (a === b) return Number.isFinite(a) ? 0 : undefined;
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    const here = scopeWith(values);
    for (const condition of own.conditions) {
      const holding = holds(condition, here);
      if (holding === false) return NaN;
      if (holding === undefined) return undefined;
    }
    const rest = given.map((i) => values?.[i] ?? NaN);
    let found: Stretch;
    if (
      varying.length === 0 &&
      (!Number.isFinite(lo) || !Number.isFinite(hi))
    ) {
      if (!Number.isFinite(lo) && !Number.isFinite(hi)) return undefined;
      found = Number.isFinite(lo) ? anchored(lo, true) : anchored(hi, false);
    } else found = numericOrTheorem(lo, hi, here, rest);
    if (found === "noValue") return NaN;
    if (found === "unknown") return undefined;
    return a <= b ? found : -found;
  };
}

/**
 * {@link integralBetween} for an integrand with cases: the integral of the
 * case that holds on each stretch between the bounds, added up. Each case's
 * integral is worked out once.
 */
function casesBetween(
  pieces: Pieces,
  x: SymbolNode,
  scope: Scope,
  outer: readonly string[],
): ReturnType<typeof integralBetween> {
  const known = new Map<string, ReturnType<typeof integralBetween>>();
  const integralOf = (piece: Node) => {
    const key = keyOf(piece);
    if (!known.has(key)) {
      known.set(key, integralBetween(piece, x, scope, outer));
    }
    return known.get(key);
  };
  return (a, b, values) => {
    if (Number.isNaN(a) || Number.isNaN(b)) return undefined;
    if (a === b) return Number.isFinite(a) ? 0 : undefined;
    const here: Record<string, number | Node> = { ...scope };
    outer.forEach((name, i) => (here[name] = values?.[i] ?? NaN));
    const stretches = pieces.stretches(Math.min(a, b), Math.max(a, b), here);
    if (!stretches) return undefined;
    let total = 0;
    for (const { from, to, piece } of stretches) {
      if (piece === "none") return NaN;
      if (piece === "unknown") return undefined;
      const part = integralOf(piece)?.(from, to, values);
      if (part === undefined || Number.isNaN(part)) return part;
      total += part;
    }
    return a <= b ? total : -total;
  };
}

/** A limit at a break, from one side, as integrating needs it. */
type Limit = number | "infinite" | "none" | "unknown";

/** A point strictly between `a` and `b`, either of which may be infinite. */
function between(a: number, b: number): number {
  if (Number.isFinite(a) && Number.isFinite(b)) return (a + b) / 2;
  if (Number.isFinite(a)) return b > a ? a + 1 : a - 1;
  if (Number.isFinite(b)) return a > b ? b + 1 : b - 1;
  return 0;
}

/**
 * The value of a break written as a number that floats hold exactly, as 0,
 * −3 or 5/4 are, or nothing for any other, as 1/3 or π/2.
 */
function heldExactly(at: Node): number | undefined {
  const negative = at.kind === "apply" && at.operator === "negate";
  const n = negative ? at.args[0]! : at;
  if (n.kind !== "rational") return undefined;
  const [top, bottom] = [BigInt(n.numerator), BigInt(n.denominator)];
  const powerOfTwo = (bottom & (bottom - 1n)) === 0n;
  const safe =
    top <= BigInt(Number.MAX_SAFE_INTEGER) &&
    top >= -BigInt(Number.MAX_SAFE_INTEGER);
  if (!powerOfTwo || !safe) return undefined;
  const value = Number(top) / Number(bottom);
  return negative ? -value : value;
}

/**
 * A set's elements from `lo` to `hi`, inclusive, in order, and whether
 * they're all of them. When there are too many to list, the first is
 * looked for, so where it breaks can still be checked.
 */
interface Listed {
  readonly elements: readonly SetElement[];
  readonly all: boolean;
}

/** How many elements of a set between bounds are listed. */
const listLimit = 16;

/** How many times the search for a first element halves its window. */
const halvings = 60;

/**
 * The elements of `set` from `lo` to `hi`, as {@link Listed}, with the
 * outer variables' values in `here` when it `varies` with them. A finite
 * set that doesn't has its elements worked out once; any other set is
 * listed, and when there are too many, the first is found by halving the
 * window it must be in.
 */
function listedBetween(
  set: Node,
  scope: Scope,
  varies: boolean,
): (lo: number, hi: number, here: Scope) => Listed {
  const points = varies ? undefined : finiteElements(set, scope);
  if (points) {
    return (lo, hi) => ({
      elements: points.filter(({ at }) => at >= lo && at <= hi),
      all: true,
    });
  }
  return (lo, hi, here) => {
    // With a limit of none, any element at all leaves it unlisted.
    if (elementsBetween(set, here, lo, hi, 0) !== undefined) {
      return { elements: [], all: true };
    }
    const listed = elementsBetween(set, here, lo, hi, listLimit);
    if (listed) return { elements: listed, all: true };
    // Too many from `from` to `upper`, and none before `from`: the first
    // half has the first, or has none and the second half does.
    let [from, upper] = [lo, hi];
    for (let i = 0; i < halvings; i++) {
      const middle = from + (upper - from) / 2;
      const first = elementsBetween(set, here, from, middle, listLimit);
      if (first === undefined) upper = middle;
      else if (first[0]) return { elements: [first[0]], all: false };
      else from = middle;
    }
    return { elements: [], all: false };
  };
}

/** Whether `value` is `∞` or `−∞`. */
function isInfinite(value: Node): boolean {
  const inner =
    value.kind === "apply" && value.operator === "negate"
      ? value.args[0]!
      : value;
  return inner.kind === "constant" && inner.name === "infinity";
}

/** The elements of a finite set, or a union of them, with their floats. */
function finiteElements(set: Node, scope: Scope): SetElement[] | undefined {
  if (set.kind === "finiteSet") {
    return set.elements.map((exact) => ({
      at: evaluateFloat(exact, scope),
      exact,
    }));
  }
  if (set.kind === "apply" && set.operator === "union") {
    const parts = set.args.map((part) => finiteElements(part, scope));
    return parts.every((p) => p !== undefined) ? parts.flat() : undefined;
  }
  return undefined;
}

/** How far out a search for breaks goes on an infinite interval. */
const searchReach = 1e6;

/** The definite integral of `f` from `from` to `to`. */
function definite(
  f: Node,
  x: SymbolNode,
  from: Node,
  to: Node,
  scope: Scope,
): IntegralResult {
  const [a, b] = [evaluateFloat(from, scope), evaluateFloat(to, scope)];
  const others = [...freeSymbols(f), ...freeSymbols(from), ...freeSymbols(to)]
    .filter((s) => !equals(s, x))
    .some((s) => typeof scope[symbolKey(s)] !== "number");
  const unsettled = others || Number.isNaN(a) || Number.isNaN(b);
  const hasCases = casesIn(f, symbolKey(x)) !== undefined;
  if (hasCases && !unsettled && a < b) {
    return definiteByCases(f, x, from, to, scope);
  }
  const F = hasCases ? undefined : antiderivative(f, x);

  if (unsettled) {
    // Bounds or parameters without numbers: the theorem, as written.
    if (F === undefined) return { problem: { kind: "noAntiderivative" } };
    const value = sum(substitute(F, x, to), negated(substitute(F, x, from)));
    return { value: presented(tidied(value)) };
  }
  if (a === b) return { value: integer(0) };
  if (a > b) {
    const swapped = definite(f, x, to, from, scope);
    return swapped.value ? { value: negatedValue(swapped.value) } : swapped;
  }

  const name = symbolKey(x);
  const special = [f, ...(F ? [F] : [])].flatMap(
    (n) =>
      specialPoints(
        n,
        scope,
        name,
        Math.max(a, -searchReach),
        Math.min(b, searchReach),
      ).points,
  );
  const breaks = special
    .filter((p) => p.at > a && p.at < b)
    .sort((p, q) => p.at - q.at)
    .filter((p, i, all) => i === 0 || p.at !== all[i - 1]!.at);

  if (F === undefined) {
    // Numerically, piece by piece. A piece beside a pole or out to infinity
    // may be integrable or not, and quadrature can't settle on a value for
    // one that isn't.
    const g = compileFloat(f, scope, name);
    const ends = [a, ...breaks.map((p) => p.at), b];
    const poles = breaks.filter((p) => p.kind === "pole").map((p) => p.at);
    let total = 0;
    for (let i = 0; i + 1 < ends.length; i++) {
      const [start, stop] = [ends[i]!, ends[i + 1]!];
      const improper =
        !Number.isFinite(start) ||
        !Number.isFinite(stop) ||
        poles.includes(start) ||
        poles.includes(stop);
      const piece = improper
        ? improperQuadrature(g, start, stop)
        : quadratureBetween(g, start, stop);
      if (piece === undefined) {
        return { problem: { kind: improper ? "unknown" : "noValue" } };
      }
      total += piece;
    }
    const value = approximateOf(Number(total.toPrecision(12)));
    return value ? { value } : { problem: { kind: "unknown" } };
  }

  // F at each end of each piece, approached from inside it.
  const points = [from, ...breaks.map((p) => p.exact), to];
  const parts: Node[] = [];
  let approximate = false;
  for (let i = 0; i + 1 < points.length; i++) {
    const ends = [
      { at: points[i + 1]!, side: "left" as const, sign: 1 },
      { at: points[i]!, side: "right" as const, sign: -1 },
    ];
    for (const { at, side, sign } of ends) {
      // At a bound where nothing breaks, F's value; elsewhere, its limit.
      const bound = at === from || at === to;
      const there = evaluateFloat(at, scope);
      if (
        bound &&
        Number.isFinite(there) &&
        !special.some((p) => p.at === there)
      ) {
        const value = numbersWorkedOut(substitute(F, x, at), scope);
        if (value !== undefined) {
          parts.push(sign > 0 ? value : negated(value));
          continue;
        }
      }
      const limit = findLimit(F, x, at, { side, scope });
      if (limit.problem) {
        return {
          problem: {
            kind: limit.problem.kind === "noValue" ? "noValue" : "unknown",
          },
        };
      }
      const value = limit.value;
      if (isInfinite(value)) return { problem: { kind: "diverges" } };
      if (value.kind === "approximate") approximate = true;
      parts.push(sign > 0 ? value : negated(value));
    }
  }
  const total = sum(...parts);
  if (approximate) {
    const value = approximateOf(evaluateFloat(total, scope));
    return value ? { value } : { problem: { kind: "unknown" } };
  }
  const value = numbersWorkedOut(total, scope);
  return value ? { value } : { problem: { kind: "unknown" } };
}

/**
 * The definite integral of `f`, which has cases, from `from` up to `to`, both
 * numbers: the integral of the case that holds on each stretch between them,
 * added up.
 */
function definiteByCases(
  f: Node,
  x: SymbolNode,
  from: Node,
  to: Node,
  scope: Scope,
): IntegralResult {
  const [a, b] = [evaluateFloat(from, scope), evaluateFloat(to, scope)];
  const pieces = takenApart(f, symbolKey(x));
  const breaks = pieces?.breaks(a, b, scope);
  const stretches = pieces?.stretches(a, b, scope);
  if (!breaks || !stretches) return { problem: { kind: "unknown" } };
  const exactly = (at: number): Node =>
    at === a ? from : at === b ? to : breaks.find((p) => p.at === at)!.exact;

  // What happens at one point doesn't change an integral, so a case that goes
  // on past a break is integrated whole.
  const runs: { from: Node; to: Node; piece: Node }[] = [];
  for (const stretch of stretches) {
    const { piece } = stretch;
    if (piece === "none") return { problem: { kind: "noValue" } };
    if (piece === "unknown") return { problem: { kind: "unknown" } };
    const last = runs.at(-1);
    if (last && equals(last.piece, piece)) last.to = exactly(stretch.to);
    else {
      runs.push({
        from: exactly(stretch.from),
        to: exactly(stretch.to),
        piece,
      });
    }
  }
  const parts: Node[] = [];
  for (const run of runs) {
    const found = definite(run.piece, x, run.from, run.to, scope);
    if (found.problem) return found;
    parts.push(found.value);
  }
  const total = sum(...parts);
  const value = parts.some((part) => part.kind === "approximate")
    ? approximateOf(evaluateFloat(total, scope))
    : numbersWorkedOut(total, scope);
  return value ? { value } : { problem: { kind: "unknown" } };
}

/**
 * `node`, a number, with each part that has an exact value written as it:
 * `ln|2| − ln|1|` is `ln 2`, and `√8 − arctan 0` is `2√2`. Nothing when it
 * has no value.
 */
function numbersWorkedOut(node: Node, scope: Scope): Node | undefined {
  if (!Number.isFinite(evaluateFloat(node, scope))) return undefined;
  const whole = exactlyWritten(node, scope);
  if (whole) return whole;
  const worked = rewriteBottomUp(node, (n) => {
    if (n.kind === "rational") return n;
    const exponent = logOfE(n);
    if (exponent) return exponent;
    return exactlyWritten(n, scope) ?? n;
  });
  return presented(tidied(worked));
}

/** `k` for `ln eᵏ`, `ln e` or `ln|e|`, which exact values don't cover. */
function logOfE(n: Node): Node | undefined {
  if (n.kind !== "call" || n.function.kind !== "constant") return undefined;
  if (n.function.name !== "ln" || n.args.length !== 1) return undefined;
  let arg = n.args[0]!;
  if (arg.kind === "apply" && arg.operator === "abs") arg = arg.args[0]!;
  if (arg.kind === "constant" && arg.name === "e") return integer(1);
  if (
    arg.kind === "apply" &&
    arg.operator === "power" &&
    arg.args[0]!.kind === "constant" &&
    arg.args[0]!.name === "e" &&
    arg.args[1]!.kind === "rational"
  ) {
    return arg.args[1];
  }
  return undefined;
}

/** The opposite of a definite integral's value. */
function negatedValue(value: Node): Node {
  if (value.kind === "approximate") {
    return approximateOf(-evaluateFloat(value)) ?? negated(value);
  }
  return evaluateExact(negated(value)) ?? negated(value);
}
