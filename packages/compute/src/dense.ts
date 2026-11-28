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
import { exactlyWritten } from "./exact.js";
import { compileHolds } from "./holds.js";
import { evaluateFloat } from "./float.js";
import { inline } from "./inline.js";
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
 * AI-GENERATED DESCRIPTION: One of the curves a graph is dense with points
 * on, from {@link denseBranches}. For `(−2)^x` the branches are `2^x` and
 * `−2^x`.
 */
export interface DenseBranch {
  /**
   * AI-GENERATED DESCRIPTION: The expression the branch follows, which has
   * no negative base under a varying exponent and can be drawn like any
   * curve, such as `−2^x`. For a relation, it's a relation, such as
   * `y < −1`.
   */
  readonly node: Node;
  /**
   * AI-GENERATED DESCRIPTION: Which points of the graph lie on this branch:
   * those where the shared exponent is a fraction in lowest terms with an
   * odd denominator and a numerator of this parity.
   */
  readonly numerator: "even" | "odd";
  // Of the fractions in lowest terms with denominators up to n, ⅔ have an
  // odd denominator as n grows (the totients of odd numbers sum to ⅔ of all
  // of them), and their numerators are even and odd equally often, as p and
  // p + q differ in parity for odd q.
  /**
   * AI-GENERATED DESCRIPTION: The share of the exponent's rational values
   * that put a point on this branch, which is always `⅓`. The remaining
   * third of rational values, and every irrational value, give no point.
   */
  readonly share: number;
}

/**
 * AI-GENERATED DESCRIPTION: What {@link denseBranches} returns for an
 * expression that has dense branches: either the branches, or a `problem`
 * saying why they can't be found.
 */
export type DenseBranches =
  | {
      /**
       * AI-GENERATED DESCRIPTION: One branch for each sign the powers can
       * take, the even numerator's first. Each is dense with points of the
       * graph wherever `where` holds.
       */
      readonly branches: readonly DenseBranch[];
      /**
       * AI-GENERATED DESCRIPTION: Where the branches are dense, as conditions
       * that must all hold. Empty when they're dense everywhere. With several
       * bases that contain the variable, it's an `or`, so `xˣ + (x + 1)ˣ` is
       * dense where `x < 0 ∨ x + 1 < 0`. Pass it as
       * {@link compileCurve}'s `where` option to draw each branch.
       */
      readonly where: readonly Condition[];
      /**
       * AI-GENERATED DESCRIPTION: The exponent the powers share. Its value at
       * a point decides whether the graph has a point there, and on which
       * branch. For `ˣ√x` it's `1/x`.
       */
      readonly exponent: Node;
    }
  | {
      /**
       * AI-GENERATED DESCRIPTION: Why the branches can't be found:
       * `differentExponents` when powers have different exponents, whose
       * signs can be tied together, as `(−1)^x · (−1)^(x+1)` is `−1`
       * everywhere; `nested` when such a power is inside another.
       */
      readonly problem: "differentExponents" | "nested";
    };

/**
 * AI-GENERATED DESCRIPTION: Finds the curves a graph is dense with points on
 * without containing any stretch of them. These come from a power with a
 * negative base and the variable in its exponent, such as `(−2)^x`.
 *
 * `(−2)^x` has a real value only where `x` is a fraction with an odd
 * denominator. It's `2^x` where the numerator is even and `−2^x` where it's
 * odd, so its graph is made of points arbitrarily close to both curves.
 * Sampling it in floating point finds almost none of them, since a float
 * that isn't a whole number has an even denominator. This function gives the
 * two curves as ordinary expressions, `2^x` and `−2^x`, which
 * {@link compileCurve} can draw, dotted for instance.
 * Likewise `x^x` gives `|x|^x` and `−|x|^x`, where `x < 0`.
 *
 * Powers with the same exponent share a sign, so `(−2)^x + (−3)^x` has two
 * branches, not four. A root with the variable in its index counts as the
 * power it is, so `ˣ√x` is `x^(1/x)`. Given a relation, the branches are
 * relations: `y < (−1)^x` gives `y < 1` and `y < −1`. Given several
 * variables, such as `["x", "y"]`, a power with any of them in its exponent
 * counts.
 *
 * Returns `undefined` when there's no such power.
 *
 * @param variables - The variable's name, or several names. Defaults to
 *   `"x"`.
 *
 * @example
 * ```ts
 * import { denseBranches } from "@math-libraries/compute";
 * import { power } from "@math-libraries/structs";
 *
 * const found = denseBranches(power(-2, "x"));
 * if (found && !("problem" in found)) found.branches.map((b) => b.node);
 * // → [2^x, −2^x]
 * ```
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
        // The negative base's size, −(−2) written as 2, however −2 was
        // written (grouped, say).
        const positive = exactlyWritten(negate(base), scope) ?? negate(base);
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
 * AI-GENERATED DESCRIPTION: Turns a relation with dense branches into a
 * function that gives, at a point, the share of nearby values that solve it.
 * A graph can shade the relation's region with this, lighter where fewer
 * values solve it. The function takes the values of `variables` in order.
 *
 * The share is the sum of the {@link DenseBranch.share} of each branch that
 * holds at the point. For `y < (−1)^x` it's `⅔` below `y = −1`, `⅓` between
 * `−1` and `1`, and `0` above. It's never `1`, since some of the exponent's
 * values give no point at all.
 *
 * It's `0` everywhere outside where the branches are dense, and everywhere
 * for a relation with no dense branches. Test those places with
 * {@link compileHolds} as usual.
 *
 * @example
 * ```ts
 * import { compileDenseShare } from "@math-libraries/compute";
 * import { lt, power } from "@math-libraries/structs";
 *
 * const share = compileDenseShare(lt("y", power(-1, "x")), {}, ["x", "y"]);
 * share(0.5, -2); // → 0.6666666666666666
 * ```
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
