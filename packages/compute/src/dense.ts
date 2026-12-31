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
} from "@bamboo-math/structs";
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
 * A `DenseBranch` is one of the curves that the points of a graph such as
 * `(−2)^x` lie along. That graph has two: `2^x` and `−2^x`. Its points are
 * packed endlessly close together along both, but never join up. You get them
 * from {@link denseBranches}, which explains why.
 */
export interface DenseBranch {
  /**
   * The branch as an ordinary expression, such as `−2^x`, which you can draw with
   * {@link compileCurve}. If you started from an inequality such as `y < (−1)^x`,
   * this is an inequality too, such as `y < −1`.
   */
  readonly node: Node;
  /**
   * Which of the graph's points lie on this branch. Write the exponent as a
   * fraction in lowest terms. If its denominator is odd, the graph has a point
   * there: on the `"even"` branch when the numerator is even, and on the `"odd"`
   * one when it's odd.
   */
  readonly numerator: "even" | "odd";
  // Of the fractions in lowest terms with denominators up to n, ⅔ have an
  // odd denominator as n grows (the totients of odd numbers sum to ⅔ of all
  // of them), and their numerators are even and odd equally often, as p and
  // p + q differ in parity for odd q.
  /**
   * How many of the exponent's fractions give a point on this branch, which is
   * always a third of them. Another third are on the other branch. The rest, and
   * every irrational number, give no point at all.
   */
  readonly share: number;
}

/**
 * `DenseBranches` is the result of {@link denseBranches}, for an expression
 * such as `(−2)^x` whose graph is made of separate points along two curves.
 *
 * Check for `problem` first: `if ("problem" in found)`. If it's there, the
 * curves couldn't be found. Otherwise you have three properties:
 *
 * - `branches`: the two curves, with the one for even numerators first.
 * - `where`: conditions for where the graph has these points, which all have to
 *   hold. It's empty when that's everywhere. For `x^x` it's `x < 0`. Pass it to
 *   {@link compileCurve} as `where` when you draw a branch.
 * - `exponent`: the exponent whose value decides whether there's a point
 *   somewhere, and on which branch. For the root `ˣ√x` it's `1/x`.
 *
 * A `problem` is one of these:
 *
 * - `"differentExponents"`: the expression has several of these powers with
 *   different exponents, as `(−1)^x · (−1)^(x+1)` does. Their signs can depend
 *   on each other, so they can't be told apart.
 * - `"nested"`: one of these powers is inside another.
 */
export type DenseBranches =
  | {
      /**
       * One branch for each sign the powers can
       * take, the even numerator's first. Each is dense with points of the
       * graph wherever `where` holds.
       */
      readonly branches: readonly DenseBranch[];
      /**
       * Where the branches are dense, as conditions
       * that must all hold. Empty when they're dense everywhere. With several
       * bases that contain the variable, it's an `or`, so `xˣ + (x + 1)ˣ` is
       * dense where `x < 0 ∨ x + 1 < 0`. Pass it as
       * {@link compileCurve}'s `where` option to draw each branch.
       */
      readonly where: readonly Condition[];
      /**
       * The exponent the powers share. Its value at
       * a point decides whether the graph has a point there, and on which
       * branch. For `ˣ√x` it's `1/x`.
       */
      readonly exponent: Node;
    }
  | {
      /**
       * Why the branches can't be found:
       * `differentExponents` when powers have different exponents, whose
       * signs can be tied together, as `(−1)^x · (−1)^(x+1)` is `−1`
       * everywhere; `nested` when such a power is inside another.
       */
      readonly problem: "differentExponents" | "nested";
    };

/**
 * Helps you graph powers such as `(−2)^x`, whose graphs are separate points
 * instead of an unbroken curve. It finds the two curves those points lie along,
 * as expressions you can draw.
 *
 * You need this for a negative number raised to a power that varies.
 * `(−2)^x` has a real value only where `x` is a fraction with an odd
 * denominator. There, it's `2^x` if the numerator is even, as at `x = 2/3`, and
 * `−2^x` if it's odd, as at `x = 1/3`. So the graph has points endlessly close
 * together along both curves, with gaps everywhere between them. (Math calls
 * such points _dense_, which is where the name comes from.)
 *
 * {@link compileCurve} can't show this from the power itself. A JavaScript
 * number can't store a fraction such as `1/3` exactly, so it only finds points
 * at whole numbers. Give it each branch instead, along with the `where` you get
 * here. Drawing the branches as dotted lines shows that they aren't solid.
 *
 * Some more examples:
 *
 * - `x^x` gives `|x|^x` and `−|x|^x`, where `x < 0`. Where `x > 0` it's an
 *   ordinary curve.
 * - `(−2)^x + (−3)^x` has two branches, not four, since powers with the same
 *   exponent always have the same sign.
 * - The root `ˣ√x` counts as the power `x^(1/x)`.
 * - The inequality `y < (−1)^x` gives two inequalities, `y < 1` and `y < −1`.
 *
 * For shading an inequality like that one, see {@link compileDenseShare}. For
 * graphs in three dimensions, see {@link compileDenseSurface} and
 * {@link compileDenseSolid}.
 *
 * @param node - The expression, equation or inequality to look for such powers
 *   in.
 * @param scope - The values of any other symbols and functions in it, such as
 *   `{ a: -2 }` for `a^x`.
 * @param variables - The name of the graph's variable, or a list of names, such
 *   as `["x", "y"]`. A power counts if any of them is in its exponent.
 *
 * @returns The branches and where to draw them, or a `problem` that kept them
 * from being found. It's `undefined` when the expression has no such power, so
 * you can graph it as usual.
 *
 * @example
 * ```ts
 * import { compileCurve, denseBranches } from "@bamboo-math/compute";
 * import { power } from "@bamboo-math/structs";
 *
 * const found = denseBranches(power(-2, "x"));
 * if (found && "branches" in found) {
 *   found.branches.map((branch) => branch.node); // → [2^x, −2^x]
 *   for (const { node } of found.branches) {
 *     const sample = compileCurve(node, {}, "x", { where: found.where });
 *     sample({ x: [-5, 5] }, 0.01).pieces; // draw these dotted
 *   }
 * }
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
 * Helps you shade inequalities such as `y < (−1)^x`, which only some of the
 * points in an area solve. It returns a function that says how large a share of
 * the points near a place are solutions, so you can shade lighter where there
 * are fewer.
 *
 * `(−1)^x` has a real value only where `x` is a fraction with an odd
 * denominator, and there it's either `1` or `−1`. (See {@link denseBranches}.)
 * So the share for `y < (−1)^x` is:
 *
 * - `⅔` below `y = −1`, where the inequality holds for either value,
 * - `⅓` between `−1` and `1`, where it holds only for `1`,
 * - `0` above that.
 *
 * It's never `1`, since `(−1)^x` has no value at a third of the fractions.
 *
 * An ordinary inequality, such as `y < x²`, always gives `0`, and so does any
 * place where the solutions aren't scattered like this, such as where `x > 0`
 * in `y < x^x`. Use {@link compileRegion} or {@link compileHolds} there.
 *
 * @param relation - The inequality to shade, such as `y < (−1)^x`.
 * @param scope - The values of any other symbols and functions in it. Pass `{}`
 *   if there are none.
 * @param variables - The names of the graph's variables, such as `["x", "y"]`.
 *   This is also the order the returned function takes their values in.
 *
 * @returns A function that takes a value for each variable, as in
 * `share(0.5, -2)`, and returns a share from `0` to `⅔`.
 *
 * @example
 * ```ts
 * import { compileDenseShare } from "@bamboo-math/compute";
 * import { lt, power } from "@bamboo-math/structs";
 *
 * const share = compileDenseShare(lt("y", power(-1, "x")), {}, ["x", "y"]);
 * share(0.5, -2); // → 0.6666666666666666
 * share(0.5, 0); // → 0.3333333333333333
 * share(0.5, 2); // → 0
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
