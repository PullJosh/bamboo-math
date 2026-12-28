import { apply, integer, type Node } from "@bamboo-math/structs";
import { negated, product, sumOf } from "./output.js";
import { isApply, isRational, isSum, termsOf } from "./polynomial.js";
import * as Q from "./q.js";

// Building results tidily, as differentiating and integrating do: small
// constructors that fold numbers and drop zeros and ones as they go, so a
// result reads 2x cos(x²), not cos(x²) · (2 · x^1).

export const zero = () => integer(0);
export const one = () => integer(1);
export const isNumber = (node: Node, value: bigint) =>
  isRational(node) && Q.eqQ(Q.qOf(node), Q.q(value));

/** Whether `node` is written with a leading minus sign, or a quotient of one. */
function looksNegative(node: Node): boolean {
  if (isRational(node)) return Q.isNegative(Q.qOf(node));
  if (node.kind !== "apply") return false;
  if (node.operator === "negate") return true;
  if (node.operator === "multiply" || node.operator === "divide") {
    return looksNegative(node.args[0]!);
  }
  return false;
}

/** The sum of `terms`, zeros dropped, with `−` for negative ones. */
export function sum(...terms: Node[]): Node {
  const all = terms
    .flatMap((t) => termsOf(t))
    .filter((t) => !isNumber(t.node, 0n))
    .map((t) =>
      looksNegative(t.node)
        ? { node: negated(t.node), negative: !t.negative }
        : t,
    );
  if (all.length === 0) return zero();
  return sumOf(all);
}

/** Numbers first, then symbols and their powers, then sums, then the rest. */
function rank(node: Node): number {
  if (isRational(node)) return 0;
  const base = isApply(node, "power") ? node.args[0]! : node;
  if (base.kind === "symbol") return 1;
  if (isSum(base)) return 2;
  return 3;
}

/**
 * The product of `factors`: numbers multiplied together in front, ones
 * dropped, signs taken out, and zero if any factor is.
 */
export function times(...factors: Node[]): Node {
  let coefficient = Q.ONE;
  const rest: Node[] = [];
  const walk = (n: Node) => {
    if (isRational(n)) {
      coefficient = Q.mul(coefficient, Q.qOf(n));
    } else if (isApply(n, "negate")) {
      coefficient = Q.neg(coefficient);
      walk(n.args[0]!);
    } else if (isApply(n, "multiply")) {
      n.args.forEach(walk);
    } else rest.push(n);
  };
  factors.forEach(walk);
  if (Q.isZero(coefficient)) return zero();
  const sorted = rest
    .map((node, i) => ({ node, i }))
    .sort((a, b) => rank(a.node) - rank(b.node) || a.i - b.i)
    .map((f) => f.node);
  const magnitude = Q.absQ(coefficient);
  const all = Q.isOne(magnitude)
    ? sorted
    : [Q.toRational(magnitude), ...sorted];
  const node = all.length === 0 ? one() : product(all);
  return Q.isNegative(coefficient) ? negated(node) : node;
}

/** `top / bottom`, or `top` alone over 1, with any sign in front. */
export function over(top: Node, bottom: Node): Node {
  if (isNumber(top, 0n)) return zero();
  // Numbers on both sides reduce to lowest terms, with the sign on top:
  // 2x/(2√u) is x/√u, and −(sin x/cos x) is −sin x/cos x.
  const [a, restTop] = coefficientOf(top);
  const [b, restBottom] = coefficientOf(bottom);
  // Over 0 there's no value, and nothing to reduce.
  if (Q.isZero(b)) return apply("divide", [top, bottom]);
  const ratio = Q.div(a, b);
  const up = times(Q.toRational(Q.q(ratio.n)), restTop);
  const down = times(Q.toRational(Q.q(ratio.d)), restBottom);
  if (isNumber(down, 1n)) return up;
  if (isRational(up)) {
    if (isRational(down)) return Q.toRational(ratio);
  }
  // A fraction bar, the default, groups each side, so neither needs brackets.
  return apply("divide", [up, down]);
}

/** `node` as a number times the rest: `−2x` is −2 and `x`. */
function coefficientOf(node: Node): [Q.Q, Node] {
  if (isRational(node)) return [Q.qOf(node), one()];
  if (isApply(node, "negate")) {
    const [c, rest] = coefficientOf(node.args[0]!);
    return [Q.neg(c), rest];
  }
  if (isApply(node, "multiply")) {
    const [first, ...others] = node.args;
    if (first && isRational(first)) return [Q.qOf(first), times(...others)];
  }
  return [Q.ONE, node];
}

/** `base` to the power `exponent`, or 1 or `base` itself where it's 0 or 1. */
export function pow(base: Node, exponent: Node): Node {
  if (isNumber(exponent, 0n)) return one();
  if (isNumber(exponent, 1n)) return base;
  return apply("power", [base, exponent]);
}

/** `c · node` for a rational `c`, as `node/2` rather than `½ node`. */
export function scaledBy(c: Q.Q, node: Node): Node {
  if (Q.isZero(c)) return zero();
  const top = times(Q.toRational(Q.q(Q.absQ(c).n)), node);
  const scaled = c.d === 1n ? top : over(top, Q.toRational(Q.q(c.d)));
  return Q.isNegative(c) ? negated(scaled) : scaled;
}
