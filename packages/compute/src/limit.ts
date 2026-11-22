import {
  apply,
  call,
  children,
  constants,
  divide,
  equals,
  freeSymbols,
  integer,
  negate,
  symbol,
  toNode,
  type Limit,
  type Node,
  type NodeLike,
  type SymbolNode,
  symbolKey,
  keyOf,
} from "@math-libraries/structs";
import { simplifyArithmetic } from "./arithmetic.js";
import { cancel } from "./cancel.js";
import { extrapolated } from "./curve.js";
import { carryOut, differentiate } from "./differentiate.js";
import { evaluateExact } from "./exact.js";
import { approximateOf, compileFloat, evaluateFloat } from "./float.js";
import { inline } from "./inline.js";
import { combineLikeTerms } from "./likeTerms.js";
import { termsOf } from "./polynomial.js";
import type { Scope } from "./scope.js";
import { rewriteBottomUp } from "./walk.js";

// Limits by the algebra of limits: each part's limit, combined, with
// cancelling and L'Hôpital's rule for the indeterminate forms 0/0 and ∞/∞
// (and 0·∞, 0⁰, ∞⁰ and 1^∞, rewritten into them). What the rules can't
// decide is estimated numerically, and comes back approximate.

/** Why `findLimit` has no value to give. */
export type LimitProblem =
  /** No value next to the point: on one side, or on both. */
  | { readonly kind: "noValue"; readonly side: "left" | "right" | "both" }
  /** Each side has a limit, but they differ, as for 1/x at 0. */
  | { readonly kind: "sidesDiffer"; readonly left: Node; readonly right: Node }
  /** It stays bounded without approaching any value, as sin(1/x) at 0. */
  | { readonly kind: "oscillates" }
  /** Neither the rules nor numbers could tell. */
  | { readonly kind: "unknown" };

/** What `findLimit` returns: the limit's value, or why there isn't one. */
export type LimitResult =
  | { readonly value: Node; readonly problem?: undefined }
  | { readonly value?: undefined; readonly problem: LimitProblem };

export interface FindLimitOptions {
  /** From below (`left`) or above (`right`) only. */
  readonly side?: "left" | "right";
  /** Values and definitions for the other symbols. */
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
  const simplify = (n: Node) => combineLikeTerms(simplifyArithmetic(n));

  /** A limit that is a constant expression: its exact value where it has one. */
  const finite = (n: Node): Lim => {
    const simple = simplify(n);
    const value = evaluateFloat(simple, scope);
    if (Number.isNaN(value)) return none;
    if (!Number.isFinite(value)) return infinite(value);
    const exact = evaluateExact(simple, scope);
    const node = exact?.kind === "rational" ? exact : simple;
    return { kind: "finite", node, value };
  };
  const isZero = (l: Lim) =>
    l.kind === "finite" &&
    (Math.abs(l.value) < 1e-14 ||
      (l.node.kind === "rational" && l.node.numerator === "0"));

  /** Values of `n` approaching the point, nearest last. */
  const near = (n: Node): number[] => {
    const f = compileFloat(n, scope, symbolKey(variable));
    const points = Number.isFinite(at)
      ? [1e-6, 1e-8].map((h) => at + side * h * Math.max(1, Math.abs(at)))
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
    const tidy = cancel(next);
    return lim(tidy, depth + 1);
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
        if (has(b)) return unknown;
        const la = lim(a, depth);
        const index = evaluateFloat(b, scope);
        const even = index % 2 === 0;
        if (la.kind === "infinite") {
          return la.sign < 0 && even ? none : la;
        }
        if (la.kind !== "finite") return la;
        if (isZero(la) && even) {
          return signNear(a) > 0 ? finite(integer(0)) : none;
        }
        return la.value < 0 && even
          ? none
          : finite(apply("root", [la.node, b]));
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
      const z = zeros.length === 1 ? zeros[0]! : apply("multiply", zeros);
      const i =
        infinities.length === 1
          ? infinities[0]!
          : apply("multiply", infinities);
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
      // A fixed power of something with a limit.
      const power = lb as Extract<Lim, { kind: "finite" }>;
      if (la.kind === "bounded") return power.value > 0 ? bounded : unknown;
      if (la.kind === "infinite") {
        if (power.value < 0) return finite(integer(0));
        if (la.sign > 0) return la;
        return Number.isInteger(power.value)
          ? infinite(power.value % 2 === 0 ? 1 : -1)
          : none;
      }
      if (isZero(la) && power.value < 0) {
        const even = Number.isInteger(power.value) && power.value % 2 === 0;
        const sign = even ? 1 : signNear(a);
        return sign === 0 ? unknown : infinite(sign);
      }
      return finite(apply("power", [la.node, power.node]));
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
    return finiteNode(apply("add", [a.node, b.node]), a.value + b.value);
  };

  const negateLim = (a: Lim): Lim => {
    if (a.kind === "infinite") return infinite(-a.sign);
    if (a.kind !== "finite") return a;
    return finiteNode(negate(a.node), -a.value);
  };

  /** The limit of a product from the limits of two factors, neither 0·∞. */
  const multiplyLims = (a: Lim, b: Lim): Lim => {
    if (a.kind === "unknown" || b.kind === "unknown") return unknown;
    if (a.kind === "none" || b.kind === "none") return none;
    const zero = (l: Lim) => l.kind === "finite" && Math.abs(l.value) < 1e-14;
    if (a.kind === "bounded" || b.kind === "bounded") {
      // Bounded times something going to 0 goes to 0.
      if (zero(a) || zero(b)) return finiteNode(integer(0), 0);
      return a.kind === "infinite" || b.kind === "infinite" ? unknown : bounded;
    }
    if (a.kind === "infinite" || b.kind === "infinite") {
      const sign = (l: Lim) =>
        l.kind === "infinite"
          ? l.sign
          : Math.sign((l as { value: number }).value);
      if (zero(a) || zero(b)) return unknown;
      return infinite(sign(a) * sign(b));
    }
    return finiteNode(apply("multiply", [a.node, b.node]), a.value * b.value);
  };

  /** A finite limit with its node tidied and, where exact, worked out. */
  const finiteNode = (node: Node, value: number): Lim => {
    const simple = combineLikeTerms(simplifyArithmetic(node));
    const exact = evaluateExact(simple, scope);
    return {
      kind: "finite",
      node: exact?.kind === "rational" ? exact : simple,
      value,
    };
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
    if (n.kind === "apply" && n.operator === "divide") {
      collect(n.args[0]!, above);
      collect(n.args[1]!, !above);
    } else if (n.kind === "apply" && n.operator === "multiply") {
      for (const arg of n.args) collect(arg, above);
    } else (above ? up : down).push(n);
  };
  collect(top, true);
  collect(bottom, false);
  const join = (factors: Node[]) =>
    factors.length === 0
      ? integer(1)
      : factors.length === 1
        ? factors[0]!
        : apply("multiply", factors);
  return divide(join(up), join(down));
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
  const points = Number.isFinite(at)
    ? [1e-4, 1e-6, 1e-8].map((h) => at + side * h * Math.max(1, Math.abs(at)))
    : [1e2, 1e4, 1e6].map((h) => Math.sign(at) * h);
  const [far, middle, nearest] = points.map(f) as [number, number, number];
  const value = extrapolated(far, middle, nearest);
  if (value === undefined) return none;
  if (!Number.isFinite(value)) return infinite(value);
  // Six significant digits: what three samples can be trusted to.
  const shown = approximateOf(Number(value.toPrecision(6)));
  return shown ? { kind: "finite", node: shown, value } : unknown;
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

/**
 * The limit of `node` as `variable` approaches `point`, from both sides
 * unless `side` says: `findLimit(sin x / x, "x", 0)` is 1. `point` may be
 * ∞ or −∞ (`constants.infinity` or its negation).
 *
 * It works by the algebra of limits: each part's limit, combined. Where
 * that meets 0/0 or ∞/∞ it cancels common factors, then uses L'Hôpital's
 * rule; 0·∞, 0⁰, ∞⁰ and 1^∞ are rewritten into those first. A function
 * like sin that keeps every value from −1 to 1 has no limit at ∞, but
 * times something going to 0 its limit is 0. Values are exact where they
 * can be: `π/2` for arctan x at ∞, `e` for (1 + 1/x)ˣ.
 *
 * What the rules can't decide (∞ − ∞, say) is estimated from values near
 * the point, and comes back as an approximate number. Otherwise there's no
 * value, and a problem says why: no value next to the point on a side,
 * sides that differ (with each side's limit), oscillation, or unknown.
 *
 * Given a written limit, such as `lim_{x→0} sin x / x`, it finds that.
 */
export function findLimit(
  node: Node,
  variable: SymbolNode | string,
  point: NodeLike,
  options?: FindLimitOptions,
): LimitResult;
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

  const written = inline(node, scope, [symbolKey(variable)]);
  if (!written) return { problem: { kind: "unknown" } };
  let ready: Node;
  try {
    ready = carryOut(written);
  } catch {
    return { problem: { kind: "unknown" } };
  }
  const from = (side: 1 | -1) =>
    oneSide(ready, { variable, point, at, side, scope });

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
