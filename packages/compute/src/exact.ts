import type { Approximate, Node, Rational } from "@math-libraries/structs";
import { approximateOf, evaluateFloat, plainDecimal } from "./float.js";
import { carriedOut } from "./differentiate.js";
import * as Q from "./q.js";
import { scopeName, type Scope } from "./scope.js";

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
  const plain = plainDecimal(String(value));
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
      const name = scopeName(node);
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
        case "subtract":
          return Q.sub(a, b);
        case "multiply":
          return args.reduce(Q.mul, Q.ONE);
        case "divide":
          return Q.isZero(b) ? fail("noValue") : Q.div(a, b);
        case "negate":
          return Q.neg(a);
        case "abs":
          return Q.absQ(a);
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
    case "call": {
      if (node.function.kind === "functionDerivative") return carriedValue();
      const fn = node.function;
      // Known functions such as sin and log are exact only at a few points,
      // which aren't worked out here.
      if (fn.kind === "constant") return fail("inexact");
      const lambda =
        fn.kind === "lambda"
          ? fn
          : fn.kind === "symbol"
            ? scope[scopeName(fn)]
            : undefined;
      const name = fn.kind === "symbol" ? scopeName(fn) : undefined;
      if (typeof lambda !== "object" || lambda.kind !== "lambda") {
        return fail("noValue");
      }
      if (name && pending.has(name)) return fail("noValue");
      if (lambda.params.length !== node.args.length) return fail("noValue");
      const args = all(node.args);
      if ("reason" in args) return args;
      const params = new Map(
        lambda.params.map((param, i) => [scopeName(param), args[i]!]),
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
