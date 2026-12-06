import { keyOf, power, sqrt, type Node } from "@math-libraries/structs";
import { over, pow, scaledBy, sum, times } from "../building.js";
import { sumOf } from "../output.js";
import { isApply, isRational, termsOf } from "../polynomial.js";
import * as Q from "../q.js";
import { rewriteBottomUp } from "../walk.js";

// Writing an antiderivative as a textbook would: each term a number times a
// product, with the number folded into a fraction bar, so x³/3 + x²/4 − 1/x
// rather than 3(x³/3) + 1/2 · (x²/2) − x^(−1).

/** A product as a number times powers of bases, by the bases' keys. */
interface Powers {
  coefficient: Q.Q;
  readonly bases: Map<string, { base: Node; exponent: Q.Q }>;
}

const emptyPowers = (): Powers => ({ coefficient: Q.ONE, bases: new Map() });

/**
 * Adds `n` to the power `exponent` to `into`, reading through signs,
 * products, quotients and rational powers.
 */
function powersOf(n: Node, into: Powers, exponent: Q.Q): void {
  if (isRational(n) && Q.isInteger(exponent)) {
    into.coefficient = Q.mul(
      into.coefficient,
      Q.pow(Q.qOf(n), Number(exponent.n)),
    );
    return;
  }
  if (isApply(n, "negate") && Q.isInteger(exponent)) {
    if (exponent.n % 2n !== 0n) into.coefficient = Q.neg(into.coefficient);
    powersOf(n.args[0]!, into, exponent);
    return;
  }
  if (isApply(n, "multiply")) {
    n.args.forEach((a) => powersOf(a, into, exponent));
    return;
  }
  if (isApply(n, "divide")) {
    powersOf(n.args[0]!, into, exponent);
    powersOf(n.args[1]!, into, Q.neg(exponent));
    return;
  }
  if (isApply(n, "power") && isRational(n.args[1]!)) {
    powersOf(n.args[0]!, into, Q.mul(exponent, Q.qOf(n.args[1])));
    return;
  }
  if (isApply(n, "root") && isRational(n.args[1]!)) {
    powersOf(n.args[0]!, into, Q.div(exponent, Q.qOf(n.args[1])));
    return;
  }
  const key = keyOf(n);
  const known = into.bases.get(key);
  into.bases.set(key, {
    base: n,
    exponent: Q.add(known?.exponent ?? Q.ZERO, exponent),
  });
}

/** `base` to the rational power `e`, on the function's name for `sin²x`. */
function powerNode(base: Node, e: Q.Q): Node {
  if (Q.isOne(e)) return base;
  if (e.n === 1n && e.d === 2n) return sqrt(base);
  if (base.kind === "call" && base.style?.parentheses === false && e.d === 1n) {
    return power.onFunction(base, Q.toRational(e));
  }
  return pow(base, Q.toRational(e));
}

/** The bases of `powers` as one quotient, without its coefficient. */
function quotientNode(powers: Powers): Node {
  const num: Node[] = [];
  const den: Node[] = [];
  for (const { base, exponent } of powers.bases.values()) {
    if (Q.isZero(exponent)) continue;
    (Q.isNegative(exponent) ? den : num).push(
      powerNode(base, Q.absQ(exponent)),
    );
  }
  return den.length === 0 ? times(...num) : over(times(...num), times(...den));
}

/**
 * `f / g` with the bases they share cancelled, as `(ln x / x) / (1/x)` is
 * `ln x`.
 */
export function quotientOf(f: Node, g: Node): Node {
  const powers = emptyPowers();
  powersOf(f, powers, Q.ONE);
  powersOf(g, powers, Q.q(-1n));
  return scaledBy(powers.coefficient, quotientNode(powers));
}

/** A term of a sum: a number times the rest. */
interface Scaled {
  readonly c: Q.Q;
  readonly rest: Node;
}

/**
 * `n` as a sum of numbers times products, with numbers multiplied into
 * sums: `−(½(x − sin x))` is −½·x and ½·sin x.
 */
function scaledTerms(n: Node): Scaled[] {
  if (isApply(n, "add")) {
    return termsOf(n).flatMap((t) =>
      scaledTerms(t.node).map((s) =>
        t.negative ? { ...s, c: Q.neg(s.c) } : s,
      ),
    );
  }
  if (
    isRational(n) ||
    isApply(n, "negate") ||
    isApply(n, "multiply") ||
    isApply(n, "divide") ||
    (isApply(n, "power") && isRational(n.args[1]!))
  ) {
    const powers = emptyPowers();
    powersOf(n, powers, Q.ONE);
    const bases = [...powers.bases.values()].filter(
      (b) => !Q.isZero(b.exponent),
    );
    const [only] = bases;
    if (
      bases.length === 1 &&
      Q.isOne(only!.exponent) &&
      isApply(only!.base, "add")
    ) {
      return scaledTerms(only!.base).map((s) => ({
        c: Q.mul(s.c, powers.coefficient),
        rest: s.rest,
      }));
    }
    return [{ c: powers.coefficient, rest: quotientNode(powers) }];
  }
  return [{ c: Q.ONE, rest: n }];
}

/** `n` with its terms written as numbers over products and like ones joined. */
function presentedSum(n: Node): Node {
  const groups = new Map<string, Scaled>();
  for (const s of scaledTerms(n)) {
    const key = keyOf(s.rest);
    const known = groups.get(key);
    groups.set(key, { c: Q.add(known?.c ?? Q.ZERO, s.c), rest: s.rest });
  }
  const terms = [...groups.values()]
    .filter((s) => !Q.isZero(s.c))
    .map((s) => ({
      node: scaledBy(Q.absQ(s.c), s.rest),
      negative: Q.isNegative(s.c),
    }));
  return terms.length === 0 ? Q.toRational(Q.ZERO) : sumOf(terms);
}

/**
 * A sum whose numbers have a common denominator, written over it, as a
 * function's argument is: `x/2 + 1/2` is `(x + 1)/2`.
 */
function overCommonDenominator(n: Node): Node {
  if (!isApply(n, "add")) return n;
  const terms = scaledTerms(n);
  const d = terms.reduce((l, t) => Q.lcm(l, t.c.d), 1n);
  if (d === 1n) return n;
  const top = sum(...terms.map((t) => scaledBy(Q.mul(t.c, Q.q(d)), t.rest)));
  return over(top, Q.toRational(Q.q(d)));
}

/**
 * `F` written as a textbook would: numbers over products, negative powers
 * as quotients, like terms joined, and `sin²x` for `(sin x)²`.
 */
export function presented(F: Node): Node {
  return rewriteBottomUp(F, (n) => {
    if (
      isApply(n, "add") ||
      isApply(n, "negate") ||
      isApply(n, "multiply") ||
      isApply(n, "divide") ||
      (isApply(n, "power") && isRational(n.args[1]!)) ||
      (isApply(n, "root") && isRational(n.args[1]!))
    ) {
      return presentedSum(n);
    }
    if (n.kind === "call" && n.args.length === 1) {
      const arg = overCommonDenominator(n.args[0]!);
      return arg === n.args[0] ? n : { ...n, args: [arg] };
    }
    return n;
  });
}
