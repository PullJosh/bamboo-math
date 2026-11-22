import {
  approximate,
  type Approximate,
  type Call,
  type Node,
  type Rational,
  symbolKey,
} from "@math-libraries/structs";
import { approximateOf, evaluateFloat } from "./float.js";
import { carriedOut } from "./differentiate.js";
import { findLimit } from "./limit.js";
import { polynomialOf } from "./polynomial.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";

// Exact evaluation: an expression's value as a rational, computed on
// bigints, when it has one.

/** Why an exact value couldn't be found, and at which node. */
export interface ExactFailure {
  /**
   * `inexact`: the value is irrational or unknown exactly, such as √2, π,
   * sin 1, or an approximate number. `noValue`: there's no real value, such
   * as 1/0 or √-1. `tooLarge`: the exact value is too large to work out,
   * such as 2^(10^9).
   */
  readonly reason: "inexact" | "noValue" | "tooLarge";
  readonly node: Node;
}

/** The most bits an exact power or factorial may take. */
const maxBits = 1_000_000;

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

/** `base` to the rational power `exponent`, exactly, or why not. */
function power(base: Q.Q, exponent: Q.Q, node: Node): Q.Q | ExactFailure {
  const fail = (reason: ExactFailure["reason"]) => ({ reason, node });
  if (Q.isZero(base) && Q.isNegative(exponent)) return fail("noValue");
  if (Q.isZero(base)) return Q.isZero(exponent) ? Q.ONE : Q.ZERO;
  const degree = exponent.d;
  // A root's index beyond this is too large to try.
  if (degree > 10_000n) return fail("tooLarge");
  const rooted = degree === 1n ? base : Q.root(base, Number(degree));
  if (rooted === undefined) {
    const evenRootOfNegative = Q.isNegative(base) && degree % 2n === 0n;
    return fail(evenRootOfNegative ? "noValue" : "inexact");
  }
  const n = exponent.n < 0n ? -exponent.n : exponent.n;
  if (BigInt(bits(rooted.n) + bits(rooted.d)) * n > BigInt(maxBits)) {
    return fail("tooLarge");
  }
  const [top, bottom] = [rooted.n ** n, rooted.d ** n];
  return exponent.n < 0n ? Q.q(bottom, top) : Q.q(top, bottom);
}

/**
 * The exact value of `node` with symbols valued by `scope`, or why there
 * isn't one. For `evaluateExact` and `evaluationProblems`.
 */
export function exactValue(
  node: Node,
  scope: Scope,
  locals: ReadonlyMap<string, Q.Q> = new Map(),
  pending: ReadonlySet<string> = new Set(),
): Q.Q | ExactFailure {
  const fail = (reason: ExactFailure["reason"], at: Node = node) => ({
    reason,
    node: at,
  });
  const ev = (n: Node) => exactValue(n, scope, locals, pending);
  /** The values of `nodes`, or the first failure among them. */
  const all = (nodes: readonly Node[]): Q.Q[] | ExactFailure => {
    const values: Q.Q[] = [];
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
  switch (node.kind) {
    case "rational":
      return Q.qOf(node);
    case "approximate":
      return fail("inexact");
    case "symbol": {
      const name = symbolKey(node);
      const local = locals.get(name);
      if (local) return local;
      const given = scope[name];
      if (typeof given === "number") return numberToQ(given) ?? fail("noValue");
      if (given === undefined || pending.has(name)) return fail("noValue");
      return exactValue(given, scope, new Map(), new Set(pending).add(name));
    }
    case "constant":
      // π and e are irrational, and ∞ and i aren't real numbers.
      return fail(
        node.name === "pi" || node.name === "e" ? "inexact" : "noValue",
      );
    case "apply": {
      const args = all(node.args);
      if ("reason" in args) return args;
      const [a = Q.ZERO, b = Q.ZERO] = args;
      switch (node.operator) {
        case "add":
          return args.reduce(Q.add, Q.ZERO);
        case "multiply":
          return args.reduce(Q.mul, Q.ONE);
        case "divide":
          return Q.isZero(b) ? fail("noValue") : Q.div(a, b);
        case "negate":
          return Q.neg(a);
        case "abs":
          return Q.absQ(a);
        case "sign":
          return Q.q(a.n < 0n ? -1n : a.n > 0n ? 1n : 0n);
        case "power":
          return power(a, b, node);
        case "root":
          return Q.isZero(b)
            ? fail("noValue")
            : power(a, Q.div(Q.ONE, b), node);
        case "factorial": {
          if (!Q.isInteger(a) || Q.isNegative(a)) return fail("noValue");
          if (a.n > 50_000n) return fail("tooLarge");
          let result = 1n;
          for (let i = 2n; i <= a.n; i++) result *= i;
          return Q.q(result);
        }
        default:
          return fail("noValue");
      }
    }
    case "derivative":
      return carriedValue();
    case "limit": {
      // Its value from findLimit, with any lambda arguments as numbers.
      const values: Record<string, number | Node> = { ...scope };
      for (const [name, q] of locals) values[name] = Q.toNumber(q);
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
      return exactValue(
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

/**
 * A known function's value where it's rational: sin, cos and tan at
 * rational multiples of π where they're rational, e⁰ = 1, ln 1 = 0,
 * log_b bᵏ = k, and the inverse functions at their zeros. Anything else is
 * inexact, or has no value where the function has none.
 */
function knownValue(
  node: Call,
  name: string,
  ev: (n: Node) => Q.Q | ExactFailure,
): Q.Q | ExactFailure {
  const [arg, base] = node.args;
  const inexact: ExactFailure = { reason: "inexact", node };
  const noValue: ExactFailure = { reason: "noValue", node };
  if (!arg) return noValue;
  const trig = ["sin", "cos", "tan", "sec", "csc", "cot"];
  if (trig.includes(name)) {
    const turns = piMultiple(arg, ev);
    if (!turns) return inexact;
    const [sin, cos] = [sinOfPi(turns), sinOfPi(Q.add(turns, Q.q(1n, 2n)))];
    const ratio = (top: Q.Q | undefined, bottom: Q.Q | undefined) =>
      top && bottom
        ? Q.isZero(bottom)
          ? noValue
          : Q.div(top, bottom)
        : inexact;
    switch (name) {
      case "sin":
        return sin ?? inexact;
      case "cos":
        return cos ?? inexact;
      case "tan":
        // tan has no value where cos is 0: at π/2 + kπ.
        if (cos && Q.isZero(cos)) return noValue;
        return tanOfPi(turns) ?? inexact;
      case "sec":
        return ratio(Q.ONE, cos);
      case "csc":
        return ratio(Q.ONE, sin);
      case "cot": {
        const tan = tanOfPi(turns);
        if (tan === undefined) {
          // cot is 0 where tan has no value: at π/2 + kπ.
          return cos && Q.isZero(cos) ? Q.ZERO : inexact;
        }
        return Q.isZero(tan) ? noValue : Q.div(Q.ONE, tan);
      }
    }
  }
  const value = ev(arg);
  if ("reason" in value) return value.reason === "noValue" ? value : inexact;
  switch (name) {
    case "exp":
      return Q.isZero(value) ? Q.ONE : inexact;
    case "ln":
      if (Q.isNegative(value) || Q.isZero(value)) return noValue;
      return Q.isOne(value) ? Q.ZERO : inexact;
    case "log": {
      const b = base ? ev(base) : Q.q(10n);
      if ("reason" in b) return b.reason === "noValue" ? b : inexact;
      if (Q.isNegative(value) || Q.isZero(value)) return noValue;
      // log_b v is the whole k with bᵏ = v, if there is one.
      for (let k = -64; k <= 64; k++) {
        if (!Q.isZero(b) && Q.eqQ(Q.pow(b, k), value)) return Q.q(BigInt(k));
      }
      return inexact;
    }
    case "arcsin":
    case "arctan":
      return Q.isZero(value) ? Q.ZERO : inexact;
    case "arccos":
      return Q.isOne(value) ? Q.ZERO : inexact;
    // The hyperbolic functions are exact only at 0, where csch and coth have
    // no value.
    case "sinh":
    case "tanh":
      return Q.isZero(value) ? Q.ZERO : inexact;
    case "cosh":
    case "sech":
      return Q.isZero(value) ? Q.ONE : inexact;
    case "csch":
    case "coth":
      return Q.isZero(value) ? noValue : inexact;
  }
  return inexact;
}

/** `node` as a rational times π, the rational, if it's exactly that. */
function piMultiple(
  node: Node,
  ev: (n: Node) => Q.Q | ExactFailure,
): Q.Q | undefined {
  const exact = ev(node);
  if (!("reason" in exact)) return Q.isZero(exact) ? Q.ZERO : undefined;
  const p = polynomialOf(node);
  const [m] = p;
  if (p.length !== 1 || !m || m.factors.length !== 1) return undefined;
  const [f] = m.factors;
  const isPi = f!.base.kind === "constant" && f!.base.name === "pi";
  return isPi && f!.exponent === 1 ? m.coefficient : undefined;
}

/** `q` reduced into [0, `period`). */
function modulo(q: Q.Q, period: Q.Q): Q.Q {
  const turns = Q.div(q, period);
  let whole = turns.n / turns.d;
  if (turns.n < 0n && turns.n % turns.d !== 0n) whole -= 1n;
  return Q.sub(q, Q.mul(Q.q(whole), period));
}

/** sin(qπ), where it's rational: at multiples of π/6 and π/2. */
function sinOfPi(q: Q.Q): Q.Q | undefined {
  const r = modulo(q, Q.q(2n));
  const table: [bigint, bigint, Q.Q][] = [
    [0n, 1n, Q.ZERO],
    [1n, 6n, Q.q(1n, 2n)],
    [1n, 2n, Q.ONE],
    [5n, 6n, Q.q(1n, 2n)],
    [1n, 1n, Q.ZERO],
    [7n, 6n, Q.q(-1n, 2n)],
    [3n, 2n, Q.q(-1n)],
    [11n, 6n, Q.q(-1n, 2n)],
  ];
  return table.find(([n, d]) => Q.eqQ(r, Q.q(n, d)))?.[2];
}

/** tan(qπ), where it's rational: at multiples of π/4 other than π/2. */
function tanOfPi(q: Q.Q): Q.Q | undefined {
  const r = modulo(q, Q.ONE);
  if (Q.isZero(r)) return Q.ZERO;
  if (Q.eqQ(r, Q.q(1n, 4n))) return Q.ONE;
  if (Q.eqQ(r, Q.q(3n, 4n))) return Q.q(-1n);
  return undefined;
}

/**
 * The value of an expression, exactly when it can be, with symbols valued
 * by `scope`. A rational value comes back as a `Rational`, worked out on
 * bigints: `1/3 + 2/3` is 1, and `(-8)^(1/3)` is -2. An irrational value
 * (√2, π, sin 1, anything with an approximate number in it), or one too
 * large to work out exactly, comes back as an `Approximate`, from
 * `evaluateFloat`'s value with at most 15 significant digits. Nothing comes
 * back when there's no real value (1/0, √-1, a symbol the scope doesn't
 * give), or when the float isn't finite either.
 * `evaluationProblems(node, scope, { exact: true })` says why a value isn't
 * exact. A number in the scope is read as it's written, so 0.1 is 1/10.
 */
export function evaluateExact(
  node: Node,
  scope: Scope = {},
): Rational | Approximate | undefined {
  const value = exactValue(node, scope);
  if (!("reason" in value)) return Q.toRational(value);
  if (value.reason === "noValue") return undefined;
  return approximateOf(evaluateFloat(node, scope));
}
