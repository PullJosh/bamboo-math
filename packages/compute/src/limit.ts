import {
  add,
  apply,
  call,
  children,
  constants,
  divide,
  equals,
  freeSymbols,
  integer,
  negate,
  subtract,
  symbol,
  toNode,
  type Limit,
  type Node,
  type NodeLike,
  type SymbolNode,
  symbolKey,
  keyOf,
} from "@bamboo-math/structs";
import { cancel } from "./cancel.js";
import { casesIn } from "./cases.js";
import { carryOut, differentiate } from "./differentiate.js";
import { exactNumber } from "./exact.js";
import * as E from "./exactNumber.js";
import { approximateOf, compileFloat, evaluateFloat } from "./float.js";
import { inline } from "./inline.js";
import { limitNear } from "./nearby.js";
import { powerExponent, rootExponent, type RealExponent } from "./realPower.js";
import { tidied } from "./likeTerms.js";
import { product as productOf } from "./output.js";
import { takenApart, type Piece } from "./pieces.js";
import { isApply, termsOf } from "./polynomial.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";
import { rewriteBottomUp } from "./walk.js";

// Limits by the algebra of limits: each part's limit, combined, with
// cancelling and L'Hôpital's rule for the indeterminate forms 0/0 and ∞/∞
// (and 0·∞, 0⁰, ∞⁰ and 1^∞, rewritten into them). What the rules can't
// decide is estimated numerically, and comes back approximate.

/**
 * Explains why {@link findLimit} found no limit. The `kind` tells you which
 * reason it is:
 *
 * - `noValue`: the expression has no values next to the point on `side`. For
 *   example, `√x` has none to the left of `0`, so it has no two-sided limit
 *   there. You also get this if a letter has no value in the scope.
 * - `sidesDiffer`: the limit from the left is different from the limit from the
 *   right, so there's no single answer. At `0`, `1/x` goes to `−∞` on one side
 *   and `∞` on the other. `left` and `right` are the two limits.
 * - `oscillates`: the expression keeps moving back and forth without settling
 *   on a value, as `sin(1/x)` does near `0`.
 * - `unknown`: there may be a limit, but it couldn't be found. You also get
 *   this if the point has no value, or if it can't work out where the cases of
 *   a piecewise function change.
 *
 * The first three mean that the limit doesn't exist, as long as every letter
 * has a value.
 */
export type LimitProblem =
  | { readonly kind: "noValue"; readonly side: "left" | "right" | "both" }
  | { readonly kind: "sidesDiffer"; readonly left: Node; readonly right: Node }
  | { readonly kind: "oscillates" }
  | { readonly kind: "unknown" };

/**
 * A `LimitResult` is what {@link findLimit} returns: either the limit, as
 * `value`, or a `problem` that says why there isn't one. Check `problem` first.
 *
 * `value` is a struct, not a JavaScript number. It's exact where possible, such
 * as `π/2` or `e`, and is `∞` or `−∞` when the expression grows without bound.
 * When the limit had to be estimated, it's an approximate number.
 */
export type LimitResult =
  | {
      /**
       * The limit, as a struct. It's exact where possible, such as `π/2` or
       * `e`, `∞` or `−∞` for an infinite limit, and an approximate number where
       * it had to be estimated.
       */
      readonly value: Node;
      readonly problem?: undefined;
    }
  | {
      readonly value?: undefined;
      /** Why there's no limit. */
      readonly problem: LimitProblem;
    };

/** Options for {@link findLimit}. */
export interface FindLimitOptions {
  /**
   * Which side to approach the point from: `"left"` for values below it, or
   * `"right"` for values above it. Leave it out for an ordinary two-sided
   * limit. A limit at `∞` or `−∞` can only be approached from one side, so this
   * is ignored there.
   */
  readonly side?: "left" | "right";
  /**
   * The values of any other letters in the expression, such as `{ a: 3 }`, and
   * the definitions of any functions. Every other letter needs a value here, or
   * no limit is found.
   */
  readonly scope?: Scope;
}

/** A limit from one side, as the algebra works with it. */
type Lim =
  | { readonly kind: "finite"; readonly node: Node; readonly value: number }
  | { readonly kind: "infinite"; readonly sign: 1 | -1 }
  /** Bounded without approaching a value, as sin x at ∞. */
  | { readonly kind: "bounded" }
  /** No value next to the point. */
  | { readonly kind: "none" }
  | { readonly kind: "unknown" };

const unknown: Lim = { kind: "unknown" };
const none: Lim = { kind: "none" };
const bounded: Lim = { kind: "bounded" };
const infinite = (sign: number): Lim => ({
  kind: "infinite",
  sign: sign < 0 ? -1 : 1,
});

/** Whether a limit is 0: as near as floats tell, or exactly. */
const isZero = (l: Lim) =>
  l.kind === "finite" &&
  (Math.abs(l.value) < 1e-14 ||
    (l.node.kind === "rational" && l.node.numerator === "0"));

/** How deep L'Hôpital's rule and rewriting may go before giving up. */
const maxDepth = 12;

/** How many parts' limits one search may work out before giving up. */
const maxSteps = 600;

/** One side of the approach to a point. */
interface Approach {
  readonly variable: SymbolNode;
  readonly point: Node;
  /** The point in floating point, or ±Infinity. */
  readonly at: number;
  /** 1 approaching from above, −1 from below. */
  readonly side: 1 | -1;
  readonly scope: Scope;
}

/** Each side's limit, worked out by the rules. */
function limitBy(whole: Node, approach: Approach): Lim {
  const { variable, scope, at, side } = approach;
  const has = (n: Node) => freeSymbols(n).some((s) => equals(s, variable));

  /**
   * The limit of a constant expression, its value given or worked out: its
   * node tidied, and a number where it's rational.
   */
  const finite = (n: Node, known?: number): Lim => {
    const simple = tidied(n);
    const value = known ?? evaluateFloat(simple, scope);
    if (Number.isNaN(value)) return none;
    if (!Number.isFinite(value)) return infinite(value);
    const exact = exactNumber(simple, scope);
    const q = "reason" in exact ? undefined : E.rationalOf(exact);
    return { kind: "finite", node: q ? Q.toRational(q) : simple, value };
  };

  /**
   * Values of `n` approaching the point, nearest last. The steps are small
   * in themselves, not in proportion to the point, so far out they stay
   * well within a period of tan or sec; they're never so small that floats
   * can't tell them from the point.
   */
  const near = (n: Node): number[] => {
    const f = compileFloat(n, scope, symbolKey(variable));
    const points = Number.isFinite(at)
      ? [1e-6, 1e-8].map((h) => at + side * Math.max(h, 1e-12 * Math.abs(at)))
      : [1e4, 1e6].map((h) => Math.sign(at) * h);
    return points.map(f);
  };
  /** The sign `n` has right next to the point, or 0 if it can't tell. */
  const signNear = (n: Node): number => {
    const [a, b] = near(n).map(Math.sign) as [number, number];
    return a === b && a !== 0 && !Number.isNaN(a) ? a : 0;
  };

  // Each part's limit is found once, by structure (style aside), and the
  // whole search is bounded, so a case the rules can't settle falls back to
  // numbers quickly.
  const memo = new Map<string, Lim>();
  let budget = maxSteps;
  const lim = (n: Node, depth: number): Lim => {
    if (depth > maxDepth || budget-- <= 0) return unknown;
    const key = keyOf(n);
    const known = memo.get(key);
    if (known) return known;
    const result = limUncached(n, depth);
    memo.set(key, result);
    return result;
  };
  const limUncached = (n: Node, depth: number): Lim => {
    if (!has(n)) return finite(n);
    switch (n.kind) {
      case "symbol":
        return Number.isFinite(at) ? finite(approach.point) : infinite(at);
      case "apply":
        return limApply(n.operator, n.args, depth, n);
      case "call":
        return limCall(n, depth);
      default:
        return unknown;
    }
  };

  /** A quotient that is 0/0 or ∞/∞: cancelled, or by L'Hôpital's rule. */
  const indeterminate = (top: Node, bottom: Node, depth: number): Lim => {
    const quotient = divide(top, bottom);
    const cancelled = cancel(quotient);
    if (cancelled !== quotient) return lim(cancelled, depth + 1);
    // L'Hôpital's rule, with the new quotient made one fraction so that
    // what the derivatives share can cancel.
    let next: Node;
    try {
      next = flatFraction(
        differentiate(top, variable),
        differentiate(bottom, variable),
      );
    } catch {
      return unknown;
    }
    const found = lim(cancel(next), depth + 1);
    // The rule says nothing when the new quotient has no limit: the one of
    // (x + sin x)/x at ∞ is 1 + cos x, but its own limit is 1.
    return found.kind === "bounded" ? unknown : found;
  };

  const limApply = (
    operator: string,
    args: readonly Node[],
    depth: number,
    node: Node,
  ): Lim => {
    const [a, b] = args as [Node, Node];
    switch (operator) {
      case "add": {
        const found = args.map((x) => lim(x, depth)).reduce(addLims);
        return found.kind === "unknown" ? dominant(node, depth) : found;
      }
      case "negate":
        return negateLim(lim(a, depth));
      case "multiply":
        return product(args, depth);
      case "divide":
        return quotient(a, b, depth);
      case "power":
        return powerLim(a, b, depth);
      case "root": {
        // A root whose index varies is a power: ⁿ√a = a^(1/n).
        if (has(b)) return powerLim(a, divide(1, b), depth);
        const exponent = rootExponent(evaluateFloat(b, scope));
        return fixedPower(a, lim(a, depth), exponent, (base) =>
          apply("root", [base, b]),
        );
      }
      case "abs": {
        const la = lim(a, depth);
        if (la.kind === "infinite") return infinite(1);
        if (la.kind !== "finite") return la;
        return finite(apply("abs", [la.node]));
      }
      default:
        return unknown;
    }
  };

  const product = (args: readonly Node[], depth: number): Lim => {
    const lims = args.map((x) => lim(x, depth));
    if (lims.some((l) => l.kind === "unknown")) return unknown;
    if (lims.some((l) => l.kind === "none")) return none;
    const zeros = args.filter((_, i) => isZero(lims[i]!));
    const infinities = args.filter((_, i) => lims[i]!.kind === "infinite");
    if (zeros.length > 0 && infinities.length > 0) {
      // 0 · ∞ as 0/(1/∞), which is 0/0.
      const rest = args.filter(
        (_, i) => !isZero(lims[i]!) && lims[i]!.kind !== "infinite",
      );
      const [z, i] = [productOf(zeros), productOf(infinities)];
      const restLim = rest.length ? product(rest, depth) : finite(integer(1));
      // A logarithm or inverse trig function is kept on top, where its
      // derivative is simple, as a textbook does: x ln x as ln x/(1/x).
      const [first, second] = hasLogarithm(z)
        ? [
            () => indeterminate(z, divide(1, i), depth),
            () => indeterminate(i, divide(1, z), depth),
          ]
        : [
            () => indeterminate(i, divide(1, z), depth),
            () => indeterminate(z, divide(1, i), depth),
          ];
      let result = first();
      if (result.kind === "unknown") result = second();
      return multiplyLims(restLim, result);
    }
    return lims.reduce(multiplyLims);
  };

  const quotient = (a: Node, b: Node, depth: number): Lim => {
    const [la, lb] = [lim(a, depth), lim(b, depth)];
    if (la.kind === "unknown" || lb.kind === "unknown") return unknown;
    if (la.kind === "none" || lb.kind === "none") return none;
    if (isZero(lb)) {
      if (isZero(la)) return indeterminate(a, b, depth);
      if (la.kind === "bounded") return unknown;
      // Something not near 0 over something that is: a pole.
      const top = la.kind === "infinite" ? la.sign : Math.sign(la.value);
      const bottom = signNear(b);
      return bottom === 0 ? unknown : infinite(top * bottom);
    }
    if (lb.kind === "infinite") {
      if (la.kind === "infinite") return indeterminate(a, b, depth);
      return finite(integer(0));
    }
    if (lb.kind === "bounded") return unknown;
    return multiplyLims(la, reciprocal(lb));
  };

  /**
   * A sum that is ∞ − ∞, with a term going to infinity taken out:
   * S = T(1 + (S − T)/T), so 2x² − x is 2x²(1 − x/(2x²)) and goes to ∞.
   */
  const dominant = (sum: Node, depth: number): Lim => {
    const terms = termsOf(sum).map((t) =>
      t.negative ? negate(t.node) : t.node,
    );
    for (const [i, term] of terms.entries()) {
      const lt = lim(term, depth);
      if (lt.kind !== "infinite") continue;
      const others = terms.filter((_, j) => j !== i);
      const rest = others.length === 1 ? others[0]! : apply("add", others);
      const factored = apply("multiply", [
        term,
        apply("add", [integer(1), divide(rest, term)]),
      ]);
      const found = lim(factored, depth + 1);
      if (found.kind !== "unknown") return found;
    }
    return unknown;
  };

  /** 1/l, for a limit l that isn't 0. */
  const reciprocal = (l: Lim): Lim =>
    l.kind === "finite" ? finite(divide(1, l.node)) : unknown;

  const powerLim = (a: Node, b: Node, depth: number): Lim => {
    const [la, lb] = [lim(a, depth), lim(b, depth)];
    if (la.kind === "unknown" || lb.kind === "unknown") return unknown;
    if (la.kind === "none" || lb.kind === "none") return none;
    const one = (l: Lim) =>
      l.kind === "finite" && Math.abs(l.value - 1) < 1e-14;

    const indeterminateForm =
      (isZero(la) && isZero(lb)) ||
      (la.kind === "infinite" && isZero(lb)) ||
      (one(la) && lb.kind === "infinite");
    if (indeterminateForm || (has(a) && has(b))) {
      // aᵇ = e^(b ln a).
      const exponent = lim(
        apply("multiply", [b, call.bare(constants.ln, a)]),
        depth + 1,
      );
      return expLim(exponent);
    }
    if (!has(b)) {
      const power = lb as Extract<Lim, { kind: "finite" }>;
      return fixedPower(a, la, powerExponent(b, scope, power.value), (base) =>
        apply("power", [base, power.node]),
      );
    }
    // A fixed base to a power with a limit.
    const base = la as Extract<Lim, { kind: "finite" }>;
    if (lb.kind === "infinite") {
      if (base.value > 1) return lb.sign > 0 ? infinite(1) : finite(integer(0));
      if (base.value >= 0 && base.value < 1) {
        return lb.sign > 0 ? finite(integer(0)) : infinite(1);
      }
      return unknown;
    }
    if (lb.kind === "bounded") return base.value > 0 ? bounded : unknown;
    return finite(apply("power", [base.node, lb.node]));
  };

  /**
   * A fixed power of `a`, whose limit is `la`, with the real domain
   * `realPower` gives it (see realPower.ts): a negative base has a power
   * only when the exponent has an odd denominator, and then an even
   * numerator makes it positive. `build` writes the power of a finite base.
   */
  const fixedPower = (
    a: Node,
    la: Lim,
    exponent: RealExponent,
    build: (base: Node) => Node,
  ): Lim => {
    const { value, oddDenominator } = exponent;
    /** The sign of the power of a negative base, or 0 if it has none. */
    const ofNegative = oddDenominator
      ? oddDenominator.evenNumerator
        ? 1
        : -1
      : 0;
    if (la.kind === "bounded") return value > 0 ? bounded : unknown;
    if (la.kind === "infinite") {
      if (value < 0) return finite(integer(0));
      if (la.sign > 0) return la;
      return ofNegative === 0 ? none : infinite(ofNegative);
    }
    if (la.kind !== "finite") return la;
    if (isZero(la)) {
      const baseSign = signNear(a);
      // Next to 0, a base that's negative needs an odd denominator.
      if (baseSign < 0 && ofNegative === 0) return none;
      if (value > 0) {
        return baseSign > 0 || ofNegative !== 0 ? finite(integer(0)) : none;
      }
      // A negative power of a base near 0: a pole, signed as the power is.
      const sign = baseSign < 0 ? ofNegative : baseSign;
      return sign === 0 ? unknown : infinite(sign);
    }
    if (la.value < 0 && ofNegative === 0) return none;
    return finite(build(la.node));
  };

  /** e to a limit. */
  const expLim = (l: Lim): Lim => {
    if (l.kind === "infinite") return l.sign > 0 ? l : finite(integer(0));
    if (l.kind !== "finite") return l;
    return finite(apply("power", [constants.e, l.node]));
  };

  const limCall = (node: Node & { kind: "call" }, depth: number): Lim => {
    const fn = node.function;
    const [u, base] = node.args;
    if (fn.kind !== "constant" || !u) return unknown;
    const c = constants;
    // tan, sec, csc and cot as quotients of sin and cos, and logs as ln.
    const sinU = call(c.sin, u);
    const cosU = call(c.cos, u);
    switch (fn.name) {
      case "tan":
        return lim(divide(sinU, cosU), depth);
      case "cot":
        return lim(divide(cosU, sinU), depth);
      case "sec":
        return lim(divide(1, cosU), depth);
      case "csc":
        return lim(divide(1, sinU), depth);
      case "log":
        return lim(
          divide(call(c.ln, u), call(c.ln, base ?? integer(10))),
          depth,
        );
      case "exp":
        return expLim(lim(u, depth));
    }
    const lu = lim(u, depth);
    if (lu.kind === "unknown" || lu.kind === "none") return lu;
    switch (fn.name) {
      case "sin":
      case "cos":
        if (lu.kind === "finite") return finite(call(fn, lu.node));
        // Every value from −1 to 1 again and again.
        return bounded;
      case "ln":
        if (lu.kind === "infinite") return lu.sign > 0 ? lu : none;
        if (lu.kind === "bounded") return unknown;
        if (isZero(lu)) return signNear(u) > 0 ? infinite(-1) : none;
        return lu.value > 0 ? finite(call(fn, lu.node)) : none;
      case "arctan":
        if (lu.kind === "infinite") {
          const half = divide(c.pi, 2);
          return finite(lu.sign > 0 ? half : negate(half));
        }
        if (lu.kind === "bounded") return unknown;
        return finite(call(fn, lu.node));
      case "arcsin":
      case "arccos":
        if (lu.kind !== "finite" || Math.abs(lu.value) > 1) return none;
        if (Math.abs(lu.value) === 1) {
          // At an edge of the domain, only from inside it: arcsin t at 1
          // from above has no limit.
          const room = signNear(lu.value > 0 ? subtract(1, u) : add(1, u));
          if (room === 0) return unknown;
          if (room < 0) return none;
        }
        return finite(call(fn, lu.node));
      // The hyperbolic functions are continuous, and keep bounded inputs
      // bounded, except csch and coth at 0.
      case "sinh":
        if (lu.kind === "infinite") return lu;
        return lu.kind === "bounded" ? bounded : finite(call(fn, lu.node));
      case "cosh":
        if (lu.kind === "infinite") return infinite(1);
        return lu.kind === "bounded" ? bounded : finite(call(fn, lu.node));
      case "tanh":
        if (lu.kind === "infinite") return finite(integer(lu.sign));
        return lu.kind === "bounded" ? bounded : finite(call(fn, lu.node));
      case "sech":
        if (lu.kind === "infinite") return finite(integer(0));
        return lu.kind === "bounded" ? bounded : finite(call(fn, lu.node));
      case "csch":
        if (lu.kind === "infinite") return finite(integer(0));
        if (lu.kind === "finite" && !isZero(lu))
          return finite(call(fn, lu.node));
        return lim(divide(1, call(c.sinh, u)), depth);
      case "coth":
        if (lu.kind === "infinite") return finite(integer(lu.sign));
        if (lu.kind === "finite" && !isZero(lu))
          return finite(call(fn, lu.node));
        return lim(divide(call(c.cosh, u), call(c.sinh, u)), depth);
    }
    return unknown;
  };

  /** The limit of a sum from the limits of two terms. */
  const addLims = (a: Lim, b: Lim): Lim => {
    if (a.kind === "unknown" || b.kind === "unknown") return unknown;
    if (a.kind === "none" || b.kind === "none") return none;
    if (a.kind === "infinite" && b.kind === "infinite") {
      // ∞ − ∞ isn't decided by the rules here.
      return a.sign === b.sign ? a : unknown;
    }
    if (a.kind === "infinite") return a;
    if (b.kind === "infinite") return b;
    if (a.kind === "bounded" || b.kind === "bounded") return bounded;
    return finite(apply("add", [a.node, b.node]), a.value + b.value);
  };

  const negateLim = (a: Lim): Lim => {
    if (a.kind === "infinite") return infinite(-a.sign);
    if (a.kind !== "finite") return a;
    return finite(negate(a.node), -a.value);
  };

  /** The limit of a product from the limits of two factors, neither 0·∞. */
  const multiplyLims = (a: Lim, b: Lim): Lim => {
    if (a.kind === "unknown" || b.kind === "unknown") return unknown;
    if (a.kind === "none" || b.kind === "none") return none;
    if (a.kind === "bounded" || b.kind === "bounded") {
      // Bounded times something going to 0 goes to 0.
      if (isZero(a) || isZero(b)) return finite(integer(0), 0);
      return a.kind === "infinite" || b.kind === "infinite" ? unknown : bounded;
    }
    if (a.kind === "infinite" || b.kind === "infinite") {
      const sign = (l: Lim) =>
        l.kind === "infinite"
          ? l.sign
          : Math.sign((l as { value: number }).value);
      if (isZero(a) || isZero(b)) return unknown;
      return infinite(sign(a) * sign(b));
    }
    return finite(apply("multiply", [a.node, b.node]), a.value * b.value);
  };

  // On one side of the point, |u| is u or −u: |x|/x is −x/x from the left.
  // So too sgn u is 1 or −1.
  const unsigned = rewriteBottomUp(whole, (n) => {
    if (n.kind !== "apply" || !has(n)) return n;
    if (n.operator !== "abs" && n.operator !== "sign") return n;
    const sign = signNear(n.args[0]!);
    if (n.operator === "sign") return sign === 0 ? n : integer(sign);
    return sign > 0 ? n.args[0]! : sign < 0 ? negate(n.args[0]!) : n;
  });
  return lim(unsigned, 0);
}

/** Whether `n` has a logarithm or inverse trig function in it. */
function hasLogarithm(n: Node): boolean {
  if (n.kind === "call" && n.function.kind === "constant") {
    const name = n.function.name;
    if (["ln", "log", "arcsin", "arccos", "arctan"].includes(name)) return true;
  }
  return children(n).some(([child]) => hasLogarithm(child));
}

/**
 * `top / bottom` as one fraction, with every fraction inside either side
 * brought together: (a/b)/(c/d) is (ad)/(bc), so `cancel` sees every
 * factor.
 */
function flatFraction(top: Node, bottom: Node): Node {
  const up: Node[] = [];
  const down: Node[] = [];
  const collect = (n: Node, above: boolean) => {
    if (isApply(n, "divide")) {
      collect(n.args[0]!, above);
      collect(n.args[1]!, !above);
    } else if (isApply(n, "multiply")) {
      for (const arg of n.args) collect(arg, above);
    } else (above ? up : down).push(n);
  };
  collect(top, true);
  collect(bottom, false);
  return divide(productOf(up), productOf(down));
}

/** A limit's value as a node: a number, an expression, or ±∞. */
const valueNode = (l: Lim): Node | undefined =>
  l.kind === "finite"
    ? l.node
    : l.kind === "infinite"
      ? l.sign > 0
        ? constants.infinity
        : negate(constants.infinity)
      : undefined;

/** The limit from one side by numbers alone, as an approximate value. */
function limitByNumbers(node: Node, approach: Approach): Lim {
  const { at, side, scope, variable } = approach;
  const f = compileFloat(node, scope, symbolKey(variable));
  const value = limitNear(f, at, side);
  if (value === undefined) return none;
  if (!Number.isFinite(value)) return infinite(value);
  // Six significant digits: what three samples can be trusted to.
  const shown = approximateOf(Number(value.toPrecision(6)));
  return shown ? { kind: "finite", node: shown, value } : unknown;
}

/**
 * What `node` is right beside a point, from each side: itself, unless it has
 * cases, which may be different ones on each side.
 */
function besideOf(
  node: Node,
  { variable, at, scope }: Omit<Approach, "side">,
): (side: 1 | -1) => Piece {
  const name = symbolKey(variable);
  if (!casesIn(node, name)) return () => node;
  const pieces = takenApart(node, name);
  return (side) => pieces?.beside(at, side, scope) ?? "unknown";
}

/** One side's limit: by the rules, or failing them by numbers. */
function oneSide(node: Node, approach: Approach): Lim {
  const found = limitBy(node, approach);
  return found.kind === "unknown" ? limitByNumbers(node, approach) : found;
}

/** A one-sided limit as a result. */
function resultOf(l: Lim, side: "left" | "right"): LimitResult {
  const value = valueNode(l);
  if (value) return { value };
  switch (l.kind) {
    case "none":
      return { problem: { kind: "noValue", side } };
    case "bounded":
      return { problem: { kind: "oscillates" } };
    default:
      return { problem: { kind: "unknown" } };
  }
}

/** `node` with `scope`'s definitions written in and carried out, ready for the rules. */
function prepared(
  node: Node,
  variable: SymbolNode,
  scope: Scope,
): Node | undefined {
  const written = inline(node, scope, [symbolKey(variable)]);
  if (!written) return undefined;
  try {
    return carryOut(written);
  } catch {
    return undefined;
  }
}

/**
 * Whether `node` runs off to ±∞ as `variable` approaches `point` from
 * `side`, proven by the rules alone. A limit the rules can't settle is no
 * proof, though values nearby may suggest one: `findLimit` would estimate
 * it, and this answers false.
 */
export function provenInfinite(
  node: Node,
  variable: string,
  point: Node,
  side: "left" | "right",
  scope: Scope = {},
): boolean {
  const at = evaluateFloat(point, scope);
  if (!Number.isFinite(at)) return false;
  const v = symbol(variable);
  const ready = prepared(node, v, scope);
  if (!ready) return false;
  const near = { variable: v, point, at, scope };
  const from = side === "left" ? -1 : 1;
  const piece = besideOf(ready, near)(from);
  if (typeof piece === "string") return false;
  return limitBy(piece, { ...near, side: from }).kind === "infinite";
}

/**
 * Finds a limit: the value an expression gets closer and closer to as its
 * variable approaches a point. For example, `sin x / x` approaches `1` as `x`
 * approaches `0`, even though it has no value at `0` itself.
 *
 * By default the point is approached from both sides, and the limit exists only
 * if they agree. Use the `side` option for a one-sided limit. To find a limit
 * at infinity, pass `constants.infinity` from `@bamboo-math/structs` as the
 * point, or `negate(constants.infinity)` for `−∞`.
 *
 * Answers are exact where possible: `arctan x` approaches `π/2` at `∞`, and
 * `(1 + 1/x)ˣ` approaches `e`. It works as you would by hand. It finds the
 * limit of each part and combines them, and when that gives something undecided
 * such as `0/0`, it cancels common factors and uses L'Hôpital's rule. If that
 * doesn't settle it, it estimates the limit from values near the point, and the
 * answer is an approximate number.
 *
 * For a piecewise function, each side uses the case that applies just beside
 * the point, whatever the value at the point is.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means).
 * @param variable - The variable that approaches the point, usually as its
 *   name, such as `"x"`.
 * @param point - What the variable approaches: a number such as `0`, an
 *   expression such as `π/2`, or `∞`.
 * @param options - Which side to approach from, and the values of any other
 *   letters.
 * @returns The limit as `value`, or a `problem`. Check `problem` first.
 *
 * @example
 * ```ts
 * import { findLimit } from "@bamboo-math/compute";
 * import { call, constants, divide } from "@bamboo-math/structs";
 *
 * // sin x / x, as x → 0
 * findLimit(divide(call(constants.sin, "x"), "x"), "x", 0); // → { value: 1 }
 *
 * // 1/x, as x → 0
 * findLimit(divide(1, "x"), "x", 0);
 * // → { problem: { kind: "sidesDiffer", left: −∞, right: ∞ } }
 * findLimit(divide(1, "x"), "x", 0, { side: "right" }); // → { value: ∞ }
 * ```
 */
export function findLimit(
  node: Node,
  variable: SymbolNode | string,
  point: NodeLike,
  options?: FindLimitOptions,
): LimitResult;
/**
 * Finds the value of a limit that's already written as one, such as
 * `lim_{x→0} sin x / x`. Use this when someone has typed the limit notation
 * themselves. The variable, the point and the side all come from the limit.
 *
 * @param written - The limit, as a struct. You can build one with `limit` from
 *   `@bamboo-math/structs`.
 * @param options - Usually just `scope`, with the values of other letters.
 *   `side` is used only if the limit doesn't have a side of its own.
 * @returns The limit as `value`, or a `problem`. Check `problem` first.
 */
export function findLimit(
  written: Limit,
  options?: FindLimitOptions,
): LimitResult;
export function findLimit(
  node: Node,
  variableOrOptions?: SymbolNode | string | FindLimitOptions,
  pointArg?: NodeLike,
  maybeOptions: FindLimitOptions = {},
): LimitResult {
  if (node.kind === "limit" && pointArg === undefined) {
    const options = (variableOrOptions as FindLimitOptions | undefined) ?? {};
    return findLimit(node.body, node.variable, node.point, {
      ...options,
      side: node.side ?? options.side,
    });
  }
  const variable =
    typeof variableOrOptions === "string"
      ? symbol(variableOrOptions)
      : (variableOrOptions as SymbolNode);
  const options = maybeOptions;
  const scope = options.scope ?? {};
  const point = toNode(pointArg!);
  const at = evaluateFloat(point, scope);
  if (Number.isNaN(at)) return { problem: { kind: "unknown" } };

  const ready = prepared(node, variable, scope);
  if (!ready) return { problem: { kind: "unknown" } };
  const near = { variable, point, at, scope };
  const beside = besideOf(ready, near);
  const from = (side: 1 | -1) => {
    const piece = beside(side);
    if (piece === "none") return none;
    if (piece === "unknown") return unknown;
    return oneSide(piece, { ...near, side });
  };

  if (!Number.isFinite(at)) {
    return resultOf(from(at > 0 ? -1 : 1), at > 0 ? "left" : "right");
  }
  if (options.side === "left") return resultOf(from(-1), "left");
  if (options.side === "right") return resultOf(from(1), "right");

  const [left, right] = [from(-1), from(1)];
  if (left.kind === "none" && right.kind === "none") {
    return { problem: { kind: "noValue", side: "both" } };
  }
  if (left.kind === "none")
    return { problem: { kind: "noValue", side: "left" } };
  if (right.kind === "none")
    return { problem: { kind: "noValue", side: "right" } };
  if (left.kind === "bounded" || right.kind === "bounded") {
    return { problem: { kind: "oscillates" } };
  }
  if (left.kind === "unknown" || right.kind === "unknown") {
    return { problem: { kind: "unknown" } };
  }
  const same =
    left.kind === "finite" && right.kind === "finite"
      ? Math.abs(left.value - right.value) <=
        1e-9 * Math.max(1, Math.abs(left.value))
      : left.kind === "infinite" &&
        right.kind === "infinite" &&
        left.sign === right.sign;
  if (same) {
    // Prefer an exact value to an approximate one.
    const exact =
      left.kind === "finite" && left.node.kind === "approximate" ? right : left;
    return { value: valueNode(exact)! };
  }
  return {
    problem: {
      kind: "sidesDiffer",
      left: valueNode(left)!,
      right: valueNode(right)!,
    },
  };
}
