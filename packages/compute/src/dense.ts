import {
  abs,
  divide,
  equals,
  freeSymbols,
  lt,
  mapNodes,
  multiply,
  negate,
  or,
  power,
  sign,
  visit,
  type Apply,
  type Condition,
  type Node,
  symbolKey,
} from "@math-libraries/structs";
import { exactValue } from "./exact.js";
import { compileHolds } from "./holds.js";
import { evaluateFloat } from "./float.js";
import { inline } from "./inline.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";

// A negative base to a power with the variable in it has a real value only
// where the exponent is a rational with an odd denominator: (−2)^x is 2^x
// where x's numerator is even and −2^x where it's odd, and has no value
// anywhere else. Both kinds of points are dense, so the graph is two curves
// that are each dense with points and contain no interval of them. Each of
// those curves is an ordinary expression, so it's sampled like any other.
//
// The same goes for a relation: y < (−1)^x holds on the rays y < 1 above x
// with an even numerator and y < −1 above x with an odd one, and nowhere
// else, so its solutions are dense in the plane without filling any of it.

/**
 * One curve a graph is dense on: the expression it follows, and which
 * points of the graph are on it, those where the exponent is a fraction in
 * lowest terms with an odd denominator and a numerator of this parity.
 */
export interface DenseBranch {
  readonly node: Node;
  readonly numerator: "even" | "odd";
  /**
   * The share of the exponent's rational values that are on this branch:
   * ⅓. Of the fractions in lowest terms with denominators up to n, ⅔ have
   * an odd denominator as n grows (the totients of odd numbers sum to ⅔ of
   * all of them), and their numerators are even and odd equally often, as
   * p and p + q differ in parity for odd q. The last ⅓ has no value, and
   * every irrational value has none either.
   */
  readonly share: number;
}

/** The dense curves of an expression, from `denseBranches`. */
export type DenseBranches =
  | {
      /**
       * One for each sign the powers can take, each dense with points of
       * the graph where `where` holds: the even numerator's first.
       */
      readonly branches: readonly DenseBranch[];
      /**
       * Where the branches are dense, as conditions that must all hold;
       * empty for everywhere. With several bases with the variable in them,
       * an `or`: `xˣ + (x + 1)ˣ` is dense where `x < 0 ∨ x + 1 < 0`.
       */
      readonly where: readonly Condition[];
      /**
       * The exponent the powers share, whose value at a point decides
       * whether there's a point of the graph there and on which branch:
       * `1/x` for `ˣ√x`.
       */
      readonly exponent: Node;
    }
  | {
      /**
       * Why the dense curves can't be found: powers with different
       * exponents, whose signs needn't be independent ((−1)^x · (−1)^(x+1)
       * is −1 at every point), or a power with one inside it.
       */
      readonly problem: "differentExponents" | "nested";
    };

/**
 * The curves `node` is dense with points on, in `variable`, where a power
 * with `variable` in its exponent has a negative base, or nothing when it
 * has no such power. `(−2)^x` gives the branches `2^x` and `−2^x`,
 * everywhere; `x^x` gives `|x|^x` and `−|x|^x`, where `x < 0`.
 * Powers with the same exponent share a sign, as their exponent's numerator
 * is the same, so `(−2)^x + (−3)^x` has two branches, not four. A root with
 * `variable` in its index counts as the power it is: `ˣ√x` is `x^(1/x)`.
 *
 * The branches are dense wherever their exponent isn't constant, since an
 * exponent that varies passes through rationals with odd denominators, and
 * odd and even numerators, arbitrarily close to every point. Where the
 * bases are positive the branches meet, on the curve `compileCurve` draws.
 *
 * Given a relation, the branches are relations: `y < (−1)^x` gives `y < 1`
 * and `y < −1`. Given several variables, such as `["x", "y"]`, a power with
 * any of them in its exponent counts, so `x < ʸ√y` has the branches
 * `x < |y|^(1/y)` and `x < −|y|^(1/y)`, where `y < 0`.
 */
export function denseBranches(
  node: Node,
  scope: Scope = {},
  variables: string | readonly string[] = "x",
): DenseBranches | undefined {
  const names = typeof variables === "string" ? [variables] : variables;
  const inlined = inline(node, scope, names);
  if (!inlined) return undefined;
  const has = (n: Node) =>
    freeSymbols(n).some((s) => names.includes(symbolKey(s)));

  /** Whether a base with no `variable` in it is negative, or may be. */
  const mayBeNegative = (base: Node) =>
    has(base) || evaluateFloat(base, scope) < 0;

  // A root with `variable` in its index is a power: ˣ√x is x^(1/x).
  const baseOf = (n: Apply) => n.args[0]!;
  const exponentOf = (n: Apply) =>
    n.operator === "root" ? divide(1, n.args[1]!) : n.args[1]!;
  const powers: Apply[] = [];
  visit(inlined, (n) => {
    if (n.kind !== "apply") return;
    if (n.operator !== "power" && n.operator !== "root") return;
    if (has(n.args[1]!) && mayBeNegative(baseOf(n))) powers.push(n);
  });
  if (powers.length === 0) return undefined;

  const exponent = exponentOf(powers[0]!);
  if (powers.some((p) => !equals(exponentOf(p), exponent))) {
    return { problem: "differentExponents" };
  }
  const inside = (outer: Node, inner: Node) =>
    outer !== inner && contains(outer, inner);
  if (powers.some((p) => powers.some((q) => inside(p, q)))) {
    return { problem: "nested" };
  }

  // A constant negative base is dense everywhere; a base with the variable
  // in it, only where it's negative.
  const varying = powers.map(baseOf).filter(has);
  const everywhere = powers.some((p) => !has(baseOf(p)));
  const distinct = varying.filter(
    (b, i) => varying.findIndex((c) => equals(b, c)) === i,
  );
  // With several, it's dense where any of them is negative.
  const negative = distinct.map((b) => lt(b, 0));
  const where: Condition[] = everywhere
    ? []
    : [negative.length === 1 ? negative[0]! : or(...negative)];
  const alone = !everywhere && distinct.length === 1;

  const branch = (numerator: "even" | "odd") =>
    mapNodes(inlined, (n) => {
      if (n.kind !== "apply" || !powers.some((p) => equals(p, n))) return n;
      const base = baseOf(n);
      if (!has(base)) {
        // −(−2) written as 2, however −2 was written (grouped, say).
        const exact = exactValue(base, scope);
        const positive =
          "reason" in exact ? negate(base) : Q.toRational(Q.absQ(exact));
        const magnitude = power(positive, exponent);
        return numerator === "even" ? magnitude : negate(magnitude);
      }
      const magnitude = power(abs(base), exponent);
      if (numerator === "even") return magnitude;
      // Where only this base decides, it's negative wherever the branch is
      // drawn; elsewhere it keeps its sign, 1 where it's positive.
      return alone ? negate(magnitude) : multiply(sign(base), magnitude);
    });
  return {
    branches: [
      { node: branch("even"), numerator: "even", share: 1 / 3 },
      { node: branch("odd"), numerator: "odd", share: 1 / 3 },
    ],
    where,
    exponent,
  };
}

/** Whether `inner`, by identity, is somewhere inside `outer`. */
function contains(outer: Node, inner: Node): boolean {
  let found = false;
  visit(outer, (n) => {
    if (n === inner) found = true;
  });
  return found;
}

/**
 * Compiles the share of solutions near a point of a relation with dense
 * branches, as a function of `variables` taken in order: the shares of the
 * branches that hold there, where they're dense, so ⅔ below y = −1 for
 * `y < (−1)^x`, ⅓ between −1 and 1, and 0 above. Never 1, as a third of the
 * exponent's rational values and all its irrational ones have no value.
 * Outside where the branches are dense, and for a relation with none, it's
 * 0: there the relation is solved like any other, with `compileHolds`.
 */
export function compileDenseShare(
  relation: Node,
  scope: Scope,
  variables: readonly string[],
): (...values: number[]) => number {
  const found = denseBranches(relation, scope, variables);
  if (!found || "problem" in found) return () => 0;
  const where = found.where.map((r) => compileHolds(r, scope, variables));
  const branches = found.branches.map((b) => ({
    holds: compileHolds(b.node, scope, variables),
    share: b.share,
  }));
  return (...values) => {
    if (!where.every((test) => test(...values) === true)) return 0;
    let share = 0;
    for (const branch of branches) {
      if (branch.holds(...values) === true) share += branch.share;
    }
    return share;
  };
}
