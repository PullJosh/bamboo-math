import {
  equals,
  freeSymbols,
  integer,
  substitute,
  symbol,
  symbolKey,
  toNode,
  type Integral,
  type Node,
  type NodeLike,
  type SymbolNode,
} from "@math-libraries/structs";
import { sum } from "../building.js";
import { carryOut } from "../differentiate.js";
import { evaluateExact, exactlyWritten } from "../exact.js";
import { approximateOf, compileFloat, evaluateFloat } from "../float.js";
import { inline } from "../inline.js";
import { tidied } from "../likeTerms.js";
import { findLimit } from "../limit.js";
import { negated } from "../output.js";
import type { Scope } from "../scope.js";
import { specialPoints } from "../curve.js";
import { rewriteBottomUp } from "../walk.js";
import { antiderivative } from "./antiderivative.js";
import { presented } from "./present.js";

// Integrating: an antiderivative by the methods of a calculus course, and a
// definite integral from it by the fundamental theorem, with limits at the
// ends and at every break in between. A definite integral with no
// antiderivative to be found is estimated numerically instead.

/**
 * AI-GENERATED DESCRIPTION: Why {@link integrate} found no value, told apart
 * by `kind`.
 */
export type IntegralProblem =
  /**
   * AI-GENERATED DESCRIPTION: No antiderivative was found by the methods
   * `integrate` knows, as for `e^(x²)`, which has none that can be written
   * with the usual functions. Only an indefinite integral, or a definite one
   * with bounds that aren't numbers, has this problem: a definite one with
   * numbers for bounds is estimated instead.
   */
  | { readonly kind: "noAntiderivative" }
  /**
   * AI-GENERATED DESCRIPTION: The definite integral runs off to infinity, as
   * `∫₀¹ 1/x dx` does at `0`, or `∫₁^∞ 1/x dx` at `∞`.
   */
  | { readonly kind: "diverges" }
  /**
   * AI-GENERATED DESCRIPTION: The integrand has no values over part of the
   * interval, as `√x` has none between `−2` and `−1`.
   */
  | { readonly kind: "noValue" }
  /**
   * AI-GENERATED DESCRIPTION: It couldn't be settled, as when a bound has no
   * value or an improper integral has no antiderivative to take limits of.
   */
  | { readonly kind: "unknown" };

/**
 * AI-GENERATED DESCRIPTION: What {@link integrate} returns: either the
 * integral's `value`, or the `problem` that kept it from being found. Check
 * `problem` first.
 */
export type IntegralResult =
  | {
      /**
       * AI-GENERATED DESCRIPTION: The integral. For an indefinite integral,
       * an antiderivative plus its `constant`, as `x³/3 + C`. For a definite
       * one, a number: exact where the antiderivative gives one, such as
       * `1/3` or `ln 2`, and an approximate number where it had to be
       * estimated.
       */
      readonly value: Node;
      /**
       * AI-GENERATED DESCRIPTION: The constant of integration added to an
       * indefinite integral's `value`: `C`, or `C₁`, `C₂` and so on when `C`
       * is already taken by the integrand or the scope. Absent for a
       * definite integral and when the `constant` option is `false`.
       */
      readonly constant?: SymbolNode;
      readonly problem?: undefined;
    }
  | {
      readonly value?: undefined;
      readonly constant?: undefined;
      /** AI-GENERATED DESCRIPTION: Why there's no value. */
      readonly problem: IntegralProblem;
    };

/** AI-GENERATED DESCRIPTION: Options for {@link integrate}. */
export interface IntegrateOptions {
  /**
   * AI-GENERATED DESCRIPTION: The lower bound of a definite integral. Give
   * it with `to`. Either may be `∞` or `−∞`. Bounds written in an integral
   * take the place of these.
   */
  readonly from?: NodeLike;
  /** AI-GENERATED DESCRIPTION: The upper bound of a definite integral. */
  readonly to?: NodeLike;
  /**
   * AI-GENERATED DESCRIPTION: Whether an indefinite integral's value has a
   * constant of integration added. `true` by default. A definite integral
   * never has one.
   */
  readonly constant?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Values and definitions for the integrand's
   * other symbols and functions.
   */
  readonly scope?: Scope;
}

/**
 * AI-GENERATED DESCRIPTION: Integrates `node` with respect to `variable`.
 *
 * Without bounds it's an indefinite integral: an antiderivative, found by
 * the methods of a calculus course (a table of integrals, substitution,
 * integration by parts, partial fractions and powers of trig functions),
 * plus a constant of integration, as `x³/3 + C`. Every antiderivative found
 * is checked by differentiating it, so the methods may fail to find one but
 * never give a wrong one. `1/x` integrates to `ln|x|`.
 *
 * With `from` and `to` it's a definite integral, found from an
 * antiderivative `F` as `F(to) − F(from)`. Where the integrand breaks
 * between the bounds, as `1/x²` does at `0`, and at a bound of `∞`, each
 * piece is taken as a limit, so an improper integral that converges has its
 * value and one that doesn't is a `diverges` problem. With no antiderivative
 * to be found, an integral over a finite interval where the integrand stays
 * finite is estimated numerically, and comes back as an approximate number.
 *
 * @example
 * ```ts
 * import { integrate } from "@math-libraries/compute";
 * import { power } from "@math-libraries/structs";
 *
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
 * AI-GENERATED DESCRIPTION: Integrates an integral written as a node, such
 * as `∫₀¹ x² dx`, using its variable and its bounds, if it has them. Bounds
 * written in the integral take the place of the `from` and `to` options.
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
    const F = antiderivative(f.node, x);
    if (F === undefined) return { problem: { kind: "noAntiderivative" } };
    if (options.constant === false) return { value: F };
    const constant = freshConstant([node, F], x, scope);
    return { value: sum(F, constant), constant };
  }
  return definite(f.node, x, toNode(options.from), toNode(options.to), scope);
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
  try {
    return { node: carryOut(written) };
  } catch (error) {
    if (error instanceof TypeError) return undefined;
    throw error;
  }
}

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
  const F = antiderivative(f, x);

  if (others || Number.isNaN(a) || Number.isNaN(b)) {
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
    const finite = Number.isFinite(a) && Number.isFinite(b);
    if (!finite || breaks.some((p) => p.kind === "pole")) {
      return { problem: { kind: "unknown" } };
    }
    const g = compileFloat(f, scope, name);
    const ends = [a, ...breaks.map((p) => p.at), b];
    let total = 0;
    for (let i = 0; i + 1 < ends.length; i++) {
      const piece = simpson(g, ends[i]!, ends[i + 1]!);
      if (piece === undefined) return { problem: { kind: "noValue" } };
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
      if (value.kind === "constant" && value.name === "infinity") {
        return { problem: { kind: "diverges" } };
      }
      if (
        value.kind === "apply" &&
        value.operator === "negate" &&
        value.args[0]!.kind === "constant" &&
        value.args[0]!.name === "infinity"
      ) {
        return { problem: { kind: "diverges" } };
      }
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

/**
 * The integral of `g` from `a` to `b` by adaptive Simpson's rule, or nothing
 * where `g` has no value.
 */
function simpson(
  g: (t: number) => number,
  a: number,
  b: number,
): number | undefined {
  // The ends may be breaks, so they're nudged inside.
  const nudge = (b - a) * 1e-12;
  const [start, stop] = [a + nudge, b - nudge];
  const [fa, fm, fb] = [g(start), g((start + stop) / 2), g(stop)];
  if (![fa, fm, fb].every(Number.isFinite)) return undefined;
  let failed = false;
  const step = (
    lo: number,
    hi: number,
    flo: number,
    fmid: number,
    fhi: number,
    whole: number,
    tolerance: number,
    depth: number,
  ): number => {
    const mid = (lo + hi) / 2;
    const [l, r] = [g((lo + mid) / 2), g((mid + hi) / 2)];
    if (!Number.isFinite(l) || !Number.isFinite(r)) {
      failed = true;
      return 0;
    }
    const left = ((mid - lo) / 6) * (flo + 4 * l + fmid);
    const right = ((hi - mid) / 6) * (fmid + 4 * r + fhi);
    const difference = left + right - whole;
    if (depth <= 0 || Math.abs(difference) <= 15 * tolerance) {
      return left + right + difference / 15;
    }
    return (
      step(lo, mid, flo, l, fmid, left, tolerance / 2, depth - 1) +
      step(mid, hi, fmid, r, fhi, right, tolerance / 2, depth - 1)
    );
  };
  const whole = ((stop - start) / 6) * (fa + 4 * fm + fb);
  const total = step(start, stop, fa, fm, fb, whole, 1e-12, 40);
  return failed ? undefined : total;
}
