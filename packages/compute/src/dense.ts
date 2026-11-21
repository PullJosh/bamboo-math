import {
  abs,
  divide,
  equals,
  freeSymbols,
  lt,
  mapNodes,
  multiply,
  negate,
  power,
  visit,
  type Apply,
  type Node,
  type Relation,
} from "@math-libraries/structs";
import { evaluateFloat } from "./float.js";
import { inline } from "./inline.js";
import { scopeName, type Scope } from "./scope.js";

// A negative base to a power with the variable in it has a real value only
// where the exponent is a rational with an odd denominator: (−2)^x is 2^x
// where x's numerator is even and −2^x where it's odd, and has no value
// anywhere else. Both kinds of points are dense, so the graph is two curves
// that are each dense with points and contain no interval of them. Each of
// those curves is an ordinary expression, so it's sampled like any other.

/** The dense curves of an expression, from `denseBranches`. */
export type DenseBranches =
  | {
      /**
       * One expression for each sign the powers can take, each dense with
       * points of the graph where `where` holds.
       */
      readonly branches: readonly Node[];
      /** Where the branches are dense, as restrictions; empty for everywhere. */
      readonly where: readonly Relation[];
    }
  | {
      /**
       * Why the dense curves can't be found: powers with different
       * exponents, whose signs needn't be independent ((−1)^x · (−1)^(x+1)
       * is −1 at every point), or a power with one inside it, or several
       * bases with the variable in them, whose curves are dense in
       * different places.
       */
      readonly problem: "differentExponents" | "nested" | "severalBases";
    };

/**
 * The curves `node` is dense with points on, in `variable`, where a power
 * with `variable` in its exponent has a negative base, or nothing when it
 * has no such power. `(−2)^x` gives the branches `2^x` and `−2^x`,
 * everywhere; `x^x` gives `|x|^x` and `(x/|x|)·|x|^x`, where `x < 0`.
 * Powers with the same exponent share a sign, as their exponent's numerator
 * is the same, so `(−2)^x + (−3)^x` has two branches, not four. A root with
 * `variable` in its index counts as the power it is: `ˣ√x` is `x^(1/x)`.
 *
 * The branches are dense wherever their exponent isn't constant, since an
 * exponent that varies passes through rationals with odd denominators, and
 * odd and even numerators, arbitrarily close to every point. Where the
 * bases are positive the branches meet, on the curve `compileCurve` draws.
 */
export function denseBranches(
  node: Node,
  scope: Scope = {},
  variable = "x",
): DenseBranches | undefined {
  const inlined = inline(node, scope, [variable]);
  if (!inlined) return undefined;
  const has = (n: Node) =>
    freeSymbols(n).some((s) => scopeName(s) === variable);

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
  if (!everywhere && distinct.length > 1) return { problem: "severalBases" };
  const where = everywhere ? [] : [lt(distinct[0]!, 0)];

  const branch = (sign: 1 | -1) =>
    mapNodes(inlined, (n) => {
      if (n.kind !== "apply" || !powers.some((p) => equals(p, n))) return n;
      const base = baseOf(n);
      if (!has(base)) {
        const positive =
          base.kind === "apply" && base.operator === "negate"
            ? base.args[0]!
            : negate(base);
        const magnitude = power(positive, exponent);
        return sign === 1 ? magnitude : negate(magnitude);
      }
      const magnitude = power(abs(base), exponent);
      return sign === 1
        ? magnitude
        : multiply(divide(base, abs(base)), magnitude);
    });
  return { branches: [branch(1), branch(-1)], where };
}

/** Whether `inner`, by identity, is somewhere inside `outer`. */
function contains(outer: Node, inner: Node): boolean {
  let found = false;
  visit(outer, (n) => {
    if (n === inner) found = true;
  });
  return found;
}
