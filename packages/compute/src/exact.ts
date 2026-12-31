import {
  approximate,
  type Call,
  type Node,
  symbolKey,
} from "@bamboo-math/structs";
import { approximateOf, evaluateFloat } from "./float.js";
import { geometricRatio } from "./geometric.js";
import { holdsWith } from "./holds.js";
import { carriedOut } from "./differentiate.js";
import * as E from "./exactNumber.js";
import { findLimit } from "./limit.js";
import { integrate } from "./integrate/index.js";
import { maxIndexTerms, termCount, type OverIndex } from "./overIndex.js";
import * as Q from "./q.js";
import { rationalExponent } from "./realPower.js";
import type { Scope } from "./scope.js";
import { undefinedTest } from "./undefinedSides.js";

// Exact evaluation: an expression's value as an exact number (a rational, or
// a sum of rational multiples of πᵏ√r), worked out on bigints, when it has
// one.

/** Why an exact value couldn't be found, and at which node. */
export interface ExactFailure {
  /**
   * `inexact`: the value is unknown exactly, such as ∛2, e, sin 1, or an
   * approximate number. `noValue`: there's no real value, such as 1/0 or
   * √-1. `tooLarge`: the exact value is too large to work out, such as
   * 2^(10^9).
   */
  readonly reason: "inexact" | "noValue" | "tooLarge";
  readonly node: Node;
}

/** The most bits an exact power or factorial may take. */
const maxBits = 1_000_000;

/**
 * The largest numerator and denominator the running total of a sum or a
 * product may have. Reducing a fraction with a long denominator is slow, and
 * a total such as 1 + 1/2 + … + 1/1000 is hundreds of digits long.
 */
const maxNumerator = 1n << BigInt(maxBits);
const maxDenominator = 1n << 1024n;

/** The most different roots and powers of π that total may have. */
const maxRunningTerms = 64;

const bits = (n: bigint) => (n < 0n ? -n : n).toString(2).length;

/** A number from a scope as an exact rational: 0.1 is 1/10, as it's written. */
function numberToQ(value: number): Q.Q | undefined {
  if (!Number.isFinite(value)) return undefined;
  // Its shortest digits, with no exponent.
  const plain = approximate(value).value;
  const negative = plain.startsWith("-");
  const [whole = "", fraction = ""] = plain.replace("-", "").split(".");
  const n = BigInt(whole + fraction) * (negative ? -1n : 1n);
  return Q.q(n, 10n ** BigInt(fraction.length));
}

/** `base` to the `exponent`, exactly, or why not. */
function power(
  base: E.ExactNumber,
  exponent: E.ExactNumber,
  node: Node,
): E.ExactNumber | ExactFailure {
  const fail = (reason: ExactFailure["reason"]) => ({ reason, node });
  const e = E.rationalOf(exponent);
  if (!e) return fail("inexact");
  if (base.length === 0) {
    if (Q.isNegative(e)) return fail("noValue");
    return E.exactOf(Q.isZero(e) ? Q.ONE : Q.ZERO);
  }
  const degree = e.d;
  // A root's index beyond this is too large to try.
  if (degree > 10_000n) return fail("tooLarge");
  let rooted: E.ExactNumber | undefined = base;
  if (degree !== 1n) {
    const sign = E.signOf(base);
    if (sign === -1 && !rationalExponent(e).oddDenominator) {
      return fail("noValue");
    }
    rooted = E.termRoot(base, Number(degree));
    if (!rooted) return fail("inexact");
  }
  const n = e.n < 0n ? -e.n : e.n;
  const size = rooted.reduce(
    (most, t) => Math.max(most, bits(t.q.n) + bits(t.q.d) + bits(t.r)),
    0,
  );
  if (BigInt(size) * n > BigInt(maxBits)) return fail("tooLarge");
  if (e.n < 0n && rooted.length > 1) return fail("inexact");
  return E.integerPower(rooted, e.n) ?? fail("tooLarge");
}

/**
 * The exact value of `node` with symbols valued by `scope`, or why there
 * isn't one: a rational, or a sum of rational multiples of πᵏ√r, so √2·√2
 * is 2 and sin(π/4) is √2/2.
 */
export function exactNumber(
  node: Node,
  scope: Scope,
  locals: ReadonlyMap<string, E.ExactNumber> = new Map(),
  pending: ReadonlySet<string> = new Set(),
): E.ExactNumber | ExactFailure {
  const fail = (reason: ExactFailure["reason"], at: Node = node) => ({
    reason,
    node: at,
  });
  const ev = (n: Node) => exactNumber(n, scope, locals, pending);
  /** The values of `nodes`, or the first failure among them. */
  const all = (nodes: readonly Node[]): E.ExactNumber[] | ExactFailure => {
    const values: E.ExactNumber[] = [];
    for (const n of nodes) {
      const value = ev(n);
      if ("reason" in value) return value;
      values.push(value);
    }
    return values;
  };
  /** A derivative's value, once carried out. */
  const carriedValue = () => {
    const out = carriedOut(node, scope, [...locals.keys()]);
    return out ? ev(out) : fail("noValue");
  };
  /** A geometric sum to infinity: its first term over 1 less its ratio. */
  const geometricSum = (n: OverIndex, ratio: Node) => {
    const from = ev(n.bounds.lower);
    if ("reason" in from) return from;
    const lower = E.rationalOf(from);
    if (!lower || !Q.isInteger(lower)) return fail("noValue");
    const inner = new Map(locals).set(symbolKey(n.variable), from);
    const a = exactNumber(n.body, scope, inner, pending);
    if ("reason" in a) return a;
    const r = ev(ratio);
    if ("reason" in r) return r;
    // Every term is 0, whatever the ratio.
    if (a.length === 0) return a;
    const one = E.exactOf(Q.ONE);
    const room = E.signOf(E.sub(one, absolute(r)));
    if (room === undefined) return fail("inexact");
    if (room <= 0) return fail("noValue");
    const inverse = E.reciprocal(E.sub(one, r));
    if (!inverse) return fail("inexact");
    return E.product(a, inverse) ?? fail("tooLarge");
  };
  /**
   * A sum's or a product's value, worked out term by term, or by its ratio
   * if it's a geometric sum to infinity.
   */
  const overIndex = (n: OverIndex): E.ExactNumber | ExactFailure => {
    const ratio = geometricRatio(n, scope, [...locals.keys()]);
    if (ratio) return geometricSum(n, ratio);
    const bounds = all([n.bounds.lower, n.bounds.upper]);
    if ("reason" in bounds) return bounds;
    const [from, to] = bounds.map(E.rationalOf);
    if (!from || !to) return fail("noValue");
    if (!Q.isInteger(from) || !Q.isInteger(to)) return fail("noValue");
    if (termCount(Number(from.n), Number(to.n)) > maxIndexTerms) {
      return fail("tooLarge");
    }
    const inner = new Map(locals);
    const isSum = n.kind === "summation";
    let total: E.ExactNumber = isSum ? [] : E.exactOf(Q.ONE);
    let inexact: ExactFailure | undefined;
    for (let i = from.n; i <= to.n; i++) {
      inner.set(symbolKey(n.variable), E.exactOf(Q.q(i)));
      const term = exactNumber(n.body, scope, inner, pending);
      if ("reason" in term) {
        // A later term with no value leaves the whole without one.
        if (term.reason === "noValue") return term;
        inexact ??= term;
        continue;
      }
      if (inexact) continue;
      const next = isSum ? E.sum(total, term) : E.product(total, term);
      const large =
        !next ||
        next.length > maxRunningTerms ||
        next.some(
          ({ q }) => q.d > maxDenominator || Q.absQ(q).n > maxNumerator,
        );
      if (large) inexact = fail("tooLarge");
      else total = next;
    }
    return inexact ?? total;
  };
  switch (node.kind) {
    case "rational":
      return E.exactOf(Q.qOf(node));
    case "approximate":
      return fail("inexact");
    case "symbol": {
      const name = symbolKey(node);
      const local = locals.get(name);
      if (local) return local;
      const given = scope[name];
      if (typeof given === "number") {
        const q = numberToQ(given);
        return q ? E.exactOf(q) : fail("noValue");
      }
      if (given === undefined || pending.has(name)) return fail("noValue");
      return exactNumber(given, scope, new Map(), new Set(pending).add(name));
    }
    case "constant":
      // e is irrational and not yet a factor of an exact number, and ∞ and
      // i aren't real numbers.
      if (node.name === "pi") return E.PI;
      return fail(node.name === "e" ? "inexact" : "noValue");
    case "apply": {
      const args = all(node.args);
      if ("reason" in args) return args;
      const [a = [], b = []] = args;
      const many = () => fail("tooLarge");
      switch (node.operator) {
        case "add":
          return args.reduce(E.sum, []);
        case "multiply": {
          let result: E.ExactNumber = E.exactOf(Q.ONE);
          for (const arg of args) {
            const next = E.product(result, arg);
            if (!next) return many();
            result = next;
          }
          return result;
        }
        case "divide": {
          if (b.length === 0) return fail("noValue");
          // A sum in a denominator isn't worked out.
          const inverse = E.reciprocal(b);
          if (!inverse) return fail("inexact");
          return E.product(a, inverse) ?? many();
        }
        case "negate":
          return E.neg(a);
        case "abs":
        case "sign": {
          const sign = E.signOf(a);
          if (sign === undefined) return fail("inexact");
          if (node.operator === "sign") return E.exactOf(Q.q(BigInt(sign)));
          return sign < 0 ? E.neg(a) : a;
        }
        case "power":
          return power(a, b, node);
        case "root": {
          const index = E.rationalOf(b);
          if (!index) return fail("inexact");
          return Q.isZero(index)
            ? fail("noValue")
            : power(a, E.exactOf(Q.div(Q.ONE, index)), node);
        }
        case "factorial": {
          const n = E.rationalOf(a);
          if (!n) return fail("inexact");
          if (!Q.isInteger(n) || Q.isNegative(n)) return fail("noValue");
          if (n.n > 50_000n) return fail("tooLarge");
          let result = 1n;
          for (let i = 2n; i <= n.n; i++) result *= i;
          return E.exactOf(Q.q(result));
        }
        default:
          return fail("noValue");
      }
    }
    case "derivative":
      return carriedValue();
    case "summation":
    case "product":
      return overIndex(node);
    case "piecewise": {
      for (const { value, condition } of node.cases) {
        const holding = holdsWith(condition, scope, locals, pending);
        if (holding) return ev(value);
        if (holding === undefined) {
          const names = [...locals.keys()];
          const isUndefined = undefinedTest(condition, scope, [], names);
          const numbers = [...locals.values()].map(E.toNumber).reverse();
          if (!isUndefined(...numbers)) return fail("noValue");
        }
      }
      return node.otherwise ? ev(node.otherwise) : fail("noValue");
    }
    case "integral": {
      if (!node.bounds) return fail("noValue");
      const values: Record<string, number | Node> = { ...scope };
      for (const [name, value] of locals) values[name] = E.toNumber(value);
      const found = integrate(node, { scope: values });
      return found.value ? ev(found.value) : fail("noValue");
    }
    case "limit": {
      // Its value from findLimit, with any lambda arguments as numbers.
      const values: Record<string, number | Node> = { ...scope };
      for (const [name, value] of locals) values[name] = E.toNumber(value);
      const found = findLimit(node, { scope: values });
      return found.value ? ev(found.value) : fail("noValue");
    }
    case "call": {
      if (node.function.kind === "functionDerivative") return carriedValue();
      const fn = node.function;
      if (fn.kind === "constant") return knownValue(node, fn.name, ev);
      const lambda =
        fn.kind === "lambda"
          ? fn
          : fn.kind === "symbol"
            ? scope[symbolKey(fn)]
            : undefined;
      const name = fn.kind === "symbol" ? symbolKey(fn) : undefined;
      if (typeof lambda !== "object" || lambda.kind !== "lambda") {
        return fail("noValue");
      }
      if (name && pending.has(name)) return fail("noValue");
      if (lambda.params.length !== node.args.length) return fail("noValue");
      const args = all(node.args);
      if ("reason" in args) return args;
      const params = new Map(
        lambda.params.map((param, i) => [symbolKey(param), args[i]!]),
      );
      return exactNumber(
        lambda.body,
        scope,
        params,
        name ? new Set(pending).add(name) : pending,
      );
    }
    default:
      return fail("noValue");
  }
}

/** The exact value of `node`, or nothing when it has none. */
export function exactlyKnown(
  node: Node,
  scope: Scope,
): E.ExactNumber | undefined {
  const value = exactNumber(node, scope);
  return "reason" in value ? undefined : value;
}

/** The value of `node`: exact where it can be, else in floating point. */
export function numberValue(node: Node, scope: Scope): number {
  const exact = exactlyKnown(node, scope);
  return exact ? E.toNumber(exact) : evaluateFloat(node, scope);
}

/**
 * A known function's exact value: sin, cos and tan (and their reciprocals)
 * at multiples of π/6 and π/4, their inverses at those values, e⁰ = 1,
 * ln 1 = 0, log_b bᵏ = k, and the hyperbolic functions at 0. Anything else
 * is inexact, or has no value where the function has none.
 */
function knownValue(
  node: Call,
  name: string,
  ev: (n: Node) => E.ExactNumber | ExactFailure,
): E.ExactNumber | ExactFailure {
  const [arg, base] = node.args;
  const inexact: ExactFailure = { reason: "inexact", node };
  const noValue: ExactFailure = { reason: "noValue", node };
  if (!arg) return noValue;
  const value = ev(arg);
  if ("reason" in value) return value.reason === "noValue" ? value : inexact;
  /** `top / bottom`, where both are known. */
  const ratio = (
    top: E.ExactNumber | undefined,
    bottom: E.ExactNumber | undefined,
  ) => {
    if (!top || !bottom) return inexact;
    if (bottom.length === 0) return noValue;
    const inverse = E.reciprocal(bottom);
    return (inverse && E.product(top, inverse)) ?? inexact;
  };
  // sin and cos, worked out only for the functions made from them.
  const turns = trigonometric.has(name) ? E.piMultipleOf(value) : undefined;
  const [sin, cos] = turns
    ? [sinOfPi(turns), sinOfPi(Q.add(turns, Q.q(1n, 2n)))]
    : [];
  const one = E.exactOf(Q.ONE);
  switch (name) {
    case "sin":
      return sin ?? inexact;
    case "cos":
      return cos ?? inexact;
    case "tan":
      return ratio(sin, cos);
    case "sec":
      return ratio(one, cos);
    case "csc":
      return ratio(one, sin);
    case "cot":
      return ratio(cos, sin);
    case "arcsin":
    case "arccos":
    case "arctan": {
      const angle = inverseTrig(name, value);
      if (angle === "noValue") return noValue;
      return angle ? E.product(E.exactOf(angle), E.PI)! : inexact;
    }
  }
  const q = E.rationalOf(value);
  if (!q) return inexact;
  switch (name) {
    case "exp":
      return Q.isZero(q) ? one : inexact;
    case "ln":
      if (Q.isNegative(q) || Q.isZero(q)) return noValue;
      return Q.isOne(q) ? [] : inexact;
    case "log": {
      const b = base ? ev(base) : E.exactOf(Q.q(10n));
      if ("reason" in b) return b.reason === "noValue" ? b : inexact;
      const bq = E.rationalOf(b);
      if (!bq) return inexact;
      if (Q.isNegative(q) || Q.isZero(q)) return noValue;
      // log_b v is the whole k with bᵏ = v, if there is one.
      for (let k = -64; k <= 64; k++) {
        if (!Q.isZero(bq) && Q.eqQ(Q.pow(bq, k), q)) {
          return E.exactOf(Q.q(BigInt(k)));
        }
      }
      return inexact;
    }
    // The hyperbolic functions are exact only at 0, where csch and coth have
    // no value.
    case "sinh":
    case "tanh":
      return Q.isZero(q) ? [] : inexact;
    case "cosh":
    case "sech":
      return Q.isZero(q) ? one : inexact;
    case "csch":
    case "coth":
      return Q.isZero(q) ? noValue : inexact;
  }
  return inexact;
}

/** The functions `knownValue` gives from sin and cos. */
const trigonometric = new Set(["sin", "cos", "tan", "sec", "csc", "cot"]);

/** `q` reduced into [0, `period`). */
function modulo(q: Q.Q, period: Q.Q): Q.Q {
  const turns = Q.div(q, period);
  let whole = turns.n / turns.d;
  if (turns.n < 0n && turns.n % turns.d !== 0n) whole -= 1n;
  return Q.sub(q, Q.mul(Q.q(whole), period));
}

const half = Q.q(1n, 2n);

/** sin(qπ) for q in [0, ½], at multiples of π/6 and π/4. */
const firstQuadrant: readonly [Q.Q, E.ExactNumber][] = [
  [Q.ZERO, []],
  [Q.q(1n, 6n), E.exactOf(half)],
  [Q.q(1n, 4n), [{ q: half, pi: 0, r: 2n }]],
  [Q.q(1n, 3n), [{ q: half, pi: 0, r: 3n }]],
  [half, E.exactOf(Q.ONE)],
];

/** sin(qπ), where it's known exactly: at multiples of π/6 and π/4. */
function sinOfPi(q: Q.Q): E.ExactNumber | undefined {
  let r = modulo(q, Q.q(2n));
  const negative = !Q.isNegative(Q.sub(r, Q.ONE));
  if (negative) r = Q.sub(r, Q.ONE);
  if (Q.isNegative(Q.sub(half, r))) r = Q.sub(Q.ONE, r);
  const found = firstQuadrant.find(([at]) => Q.eqQ(at, r))?.[1];
  return found && (negative ? E.neg(found) : found);
}

/**
 * The angle, as a multiple of π, whose sine, cosine or tangent is `value`,
 * in the inverse function's range, where it's in the table; `noValue`
 * outside [−1, 1] for arcsin and arccos.
 */
function inverseTrig(
  name: "arcsin" | "arccos" | "arctan",
  value: E.ExactNumber,
): Q.Q | "noValue" | undefined {
  if (name !== "arctan") {
    const size = E.signOf(E.sub(E.exactOf(Q.ONE), absolute(value)));
    if (size === -1) return "noValue";
  }
  // Angles in [−½, ½] turns of π, where arcsin and arctan take their values.
  const angles = firstQuadrant.flatMap(([at]) =>
    Q.isZero(at) ? [at] : [at, Q.neg(at)],
  );
  if (name === "arctan") {
    return angles.find((at) => {
      const [sin, cos] = [sinOfPi(at), sinOfPi(Q.add(at, half))];
      if (!sin || !cos || cos.length === 0) return false;
      const tan = E.product(sin, E.reciprocal(cos)!);
      return tan !== undefined && E.equal(tan, value);
    });
  }
  const arcsin = angles.find((at) => {
    const sin = sinOfPi(at);
    return sin !== undefined && E.equal(sin, value);
  });
  // arccos v is π/2 − arcsin v.
  return arcsin && (name === "arcsin" ? arcsin : Q.sub(half, arcsin));
}

const absolute = (a: E.ExactNumber): E.ExactNumber =>
  E.signOf(a) === -1 ? E.neg(a) : a;

/**
 * `node`'s exact value in its one spelling, as `evaluateExact` writes it, or
 * nothing when it has no exact value.
 */
export function exactlyWritten(node: Node, scope: Scope): Node | undefined {
  const value = exactlyKnown(node, scope);
  return value && E.exactNode(value);
}

/**
 * Calculates the value of an expression, keeping it exact where possible. `√8`
 * gives `2√2` instead of `2.828…`, and `1/3 + 2/3` gives exactly `1`.
 *
 * Use it when a person will see the answer. If you only need an ordinary
 * JavaScript number, {@link evaluateFloat} is quicker.
 *
 * An answer can be exact when it's made of whole numbers, fractions, square
 * roots and `π`. For example, `sin(π/4)` gives `√2/2`. Equal answers are always
 * written the same way, however the expression was written: `½π` and `π/2` both
 * give `π/2`.
 *
 * Any other value, such as `∛2`, `e` or `sin 1`, comes back as an approximate
 * number with up to 15 significant digits. So does a value too large to work
 * out exactly, or one calculated from an approximate number. To find out why an
 * answer isn't exact, call {@link evaluationProblems} with `{ exact: true }`.
 *
 * - An endless sum has a value only if it's geometric, meaning each term is the
 *   one before times a fixed ratio. For example, `∑_{n=0}^∞ 1/2ⁿ` is `2`. Other
 *   endless sums aren't worked out, even if they do approach a number.
 * - A piecewise function has the value of its first case whose condition is
 *   true, as tested by {@link holds}. A condition that has no value at that
 *   point, such as `1/x > 0` at `0`, counts as not true.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means).
 * @param scope - The values of the letters in the expression, such as
 *   `{ x: 2 }`.
 * @returns The value as a struct, or `undefined` if there's no real value. That
 *   happens for `1/0`, for `√(−1)`, and when `scope` is missing a letter.
 *
 * @example
 * ```ts
 * import { evaluateExact } from "@bamboo-math/compute";
 * import { call, constants, divide, sqrt } from "@bamboo-math/structs";
 *
 * evaluateExact(sqrt("x"), { x: 8 }); // → 2√2
 * evaluateExact(call(constants.sin, divide(constants.pi, 4))); // → √2/2
 * evaluateExact(divide(1, 0)); // → undefined
 * ```
 */
export function evaluateExact(node: Node, scope: Scope = {}): Node | undefined {
  const value = exactNumber(node, scope);
  if (!("reason" in value)) return E.exactNode(value);
  if (value.reason === "noValue") return undefined;
  return approximateOf(evaluateFloat(node, scope));
}
