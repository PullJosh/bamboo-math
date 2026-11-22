import {
  approximate,
  freeSymbols,
  logBase,
  type Approximate,
  type Limit,
  type Node,
  type Rational,
  symbolKey,
} from "@math-libraries/structs";
import { carriedOut } from "./differentiate.js";
import { findLimit } from "./limit.js";
import type { Scope } from "./scope.js";

// Floating-point evaluation. An expression is compiled once into a function
// of one variable, so evaluating it at many points, as a graph does, doesn't
// walk the tree or look up the scope again.

/** Real functions of one argument, by the name of their known constant. */
export const realFunctions: Readonly<
  Partial<Record<string, (x: number) => number>>
> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  cot: (x) => 1 / Math.tan(x),
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sech: (x) => 1 / Math.cosh(x),
  csch: (x) => 1 / Math.sinh(x),
  coth: (x) => 1 / Math.tanh(x),
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
};

/** n! for whole n, NaN otherwise. */
export function realFactorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) return NaN;
  if (n > 170) return Infinity;
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

/**
 * The real `index`th root of `radicand`: odd roots of negatives are negative,
 * other roots of negatives have no value, and there is no zeroth root.
 */
export function realRoot(radicand: number, index: number): number {
  if (index === 0) return NaN;
  if (radicand < 0) {
    const odd = Number.isInteger(index) && Math.abs(index) % 2 === 1;
    return odd ? -((-radicand) ** (1 / index)) : NaN;
  }
  return radicand ** (1 / index);
}

const isOddDenominator = (node: Node): node is Rational =>
  node.kind === "rational" && BigInt(node.denominator) % 2n === 1n;

/**
 * A compiled piece of an expression: its value given the variables' values,
 * in order, and the arguments of the lambda it's inside, if any.
 */
type Compiled = (values: readonly number[], args: readonly number[]) => number;

const constant =
  (n: number): Compiled =>
  () =>
    n;
const noValue = constant(NaN);

/**
 * Compiles `node` into a function of `variable`, evaluated in floating
 * point with every other symbol valued by `scope`. The function returns NaN
 * where there is no single real value: a symbol or function the scope
 * doesn't give, division by zero, a logarithm of a negative, `i`, `±`, a
 * definition that refers back to itself, or anything that isn't a number,
 * such as an equation or a set (see `evaluationProblems` to tell those
 * apart). Angles are in radians. A negative base to an exact power with an
 * odd denominator is real, as on paper: `(-8)^(1/3)` is -2, and `x^(2/3)`
 * is defined for every real x. `variable` hides any value the scope gives
 * it, inside definitions too.
 *
 * Given a list of variables, such as `["x", "y"]`, it compiles a function
 * of all of them, taking their values in the same order.
 */
export function compileFloat(
  node: Node,
  scope?: Scope,
  variable?: string,
): (value: number) => number;
export function compileFloat(
  node: Node,
  scope: Scope,
  variables: readonly string[],
): (...values: number[]) => number;
export function compileFloat(
  node: Node,
  scope: Scope = {},
  variables: string | readonly string[] = "x",
): (...values: number[]) => number {
  if (typeof variables !== "string") {
    const compiled = compilerFor(scope, variables)(node, [], new Set());
    return (...values) => compiled(values, []);
  }
  const compiled = compilerFor(scope, [variables])(node, [], new Set());
  // One array for every call, so a graph's many calls allocate nothing.
  const values = [0];
  return (value) => {
    values[0] = value;
    return compiled(values, []);
  };
}

/** The compiler for one scope and its variables, with each definition compiled once. */
function compilerFor(scope: Scope, variables: readonly string[]) {
  const definitions = new Map<string, Compiled>();
  const functions = new Map<string, { arity: number; body: Compiled }>();

  const compile = (
    node: Node,
    params: readonly string[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    const each = (nodes: readonly Node[]) =>
      nodes.map((n) => compile(n, params, pending));
    switch (node.kind) {
      case "rational":
        return constant(Number(node.numerator) / Number(node.denominator));
      case "approximate":
        return constant(Number(node.value));
      case "symbol": {
        const name = symbolKey(node);
        const index = params.indexOf(name);
        if (index >= 0) return (_, args) => args[index]!;
        const variable = variables.indexOf(name);
        if (variable >= 0) return (values) => values[variable]!;
        const given = scope[name];
        if (typeof given === "number") return constant(given);
        if (given === undefined || pending.has(name)) return noValue;
        // A definition sees the variable but no lambda's parameters. Inside
        // a cycle every definition is NaN, so caching one cut short by a
        // cycle is still right.
        let compiled = definitions.get(name);
        if (!compiled) {
          compiled = compile(given, [], new Set(pending).add(name));
          definitions.set(name, compiled);
        }
        return compiled;
      }
      case "constant":
        return constant(
          node.name === "pi"
            ? Math.PI
            : node.name === "e"
              ? Math.E
              : node.name === "infinity"
                ? Infinity
                : NaN,
        );
      case "apply": {
        const args = each(node.args);
        const [a = noValue, b = noValue] = args;
        switch (node.operator) {
          case "add":
            return (v, l) => args.reduce((sum, f) => sum + f(v, l), 0);
          case "subtract":
            return (v, l) => a(v, l) - b(v, l);
          case "multiply":
            return (v, l) => args.reduce((product, f) => product * f(v, l), 1);
          case "divide":
            return (v, l) => a(v, l) / b(v, l);
          case "negate":
            return (v, l) => -a(v, l);
          case "power": {
            const exponent = node.args[1]!;
            if (!isOddDenominator(exponent)) {
              return (v, l) => a(v, l) ** b(v, l);
            }
            const even = BigInt(exponent.numerator) % 2n === 0n;
            const e = Number(exponent.numerator) / Number(exponent.denominator);
            return (v, l) => {
              const base = a(v, l);
              if (base >= 0) return base ** e;
              const magnitude = (-base) ** e;
              return even ? magnitude : -magnitude;
            };
          }
          case "root":
            return (v, l) => realRoot(a(v, l), b(v, l));
          case "abs":
            return (v, l) => Math.abs(a(v, l));
          case "factorial":
            return (v, l) => realFactorial(a(v, l));
          default:
            return noValue;
        }
      }
      case "derivative":
        return compileDerivative(node, params, pending);
      case "limit":
        return compileLimit(node, params);
      case "call": {
        if (node.function.kind === "functionDerivative") {
          return compileDerivative(node, params, pending);
        }
        const args = each(node.args);
        const fn = node.function;
        if (fn.kind === "constant") {
          const base = logBase(node);
          if (base !== undefined) {
            const [x, b] = args as [Compiled, Compiled];
            return (v, l) => Math.log(x(v, l)) / Math.log(b(v, l));
          }
          const real = realFunctions[fn.name];
          const [x] = args;
          return real && args.length === 1 ? (v, l) => real(x!(v, l)) : noValue;
        }
        const body = functionBody(fn, params, pending);
        if (!body || body.arity !== args.length) return noValue;
        return (v, l) =>
          body.body(
            v,
            args.map((f) => f(v, l)),
          );
      }
      default:
        return noValue;
    }
  };

  /**
   * A derivative compiled as what it is once carried out, which sees the
   * variables and the lambda parameters around it, not the scope's values
   * for them.
   */
  const compileDerivative = (
    node: Node,
    params: readonly string[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    const out = carriedOut(node, scope, [...variables, ...params]);
    return out ? compile(out, params, pending) : noValue;
  };

  /**
   * A limit's value, from `findLimit`: found once if it doesn't depend on
   * the variables or the lambda parameters around it, and otherwise at
   * each call, with their values in the scope.
   */
  const compileLimit = (node: Limit, params: readonly string[]): Compiled => {
    const outer = [...variables, ...params];
    const depends = freeSymbols(node).some((s) => outer.includes(symbolKey(s)));
    const valueIn = (values: Scope) => {
      const found = findLimit(node, { scope: values });
      return found.value ? evaluateFloat(found.value, values) : NaN;
    };
    if (!depends) return constant(valueIn(scope));
    return (v, l) => {
      const values: Record<string, number | Node> = { ...scope };
      variables.forEach((name, i) => (values[name] = v[i]!));
      params.forEach((name, i) => (values[name] = l[i]!));
      return valueIn(values);
    };
  };

  /** A function's compiled body and arity, if `fn` names or is a lambda. */
  const functionBody = (
    fn: Node,
    params: readonly string[],
    pending: ReadonlySet<string>,
  ): { arity: number; body: Compiled } | undefined => {
    if (fn.kind === "lambda") {
      return {
        arity: fn.params.length,
        body: compile(fn.body, fn.params.map(symbolKey), pending),
      };
    }
    if (fn.kind !== "symbol") return undefined;
    const name = symbolKey(fn);
    const given = scope[name];
    if (params.includes(name) || variables.includes(name)) return undefined;
    if (given === undefined || typeof given === "number") return undefined;
    if (given.kind !== "lambda" || pending.has(name)) return undefined;
    let compiled = functions.get(name);
    if (!compiled) {
      compiled = {
        arity: given.params.length,
        body: compile(
          given.body,
          given.params.map(symbolKey),
          new Set(pending).add(name),
        ),
      };
      functions.set(name, compiled);
    }
    return compiled;
  };

  return compile;
}

/**
 * The value of an expression in floating point, with every symbol valued by
 * `scope`: what `compileFloat`'s function gives, NaN where there's no single
 * real value. To evaluate at many points, compile once with `compileFloat`.
 */
export function evaluateFloat(node: Node, scope: Scope = {}): number {
  return compilerFor(scope, [])(node, [], new Set())([], []);
}

/**
 * The most significant digits a float is trusted to: a double holds 15 to
 * 17, and rounding along the way can spoil the last of them.
 */
const trustedDigits = 15;

/** A finite float as an approximate number, and nothing for NaN or ±∞. */
export function approximateOf(value: number): Approximate | undefined {
  if (!Number.isFinite(value)) return undefined;
  // JavaScript's shortest digits that read back as the same float.
  const written = String(Object.is(value, -0) ? 0 : value);
  const [mantissa = "", exponent] = written.split("e");
  const digits = mantissa.replace(/[-.]/g, "").replace(/^0+/, "");
  const significant = Math.min(Math.max(digits.length, 1), trustedDigits);
  const number = approximate(plainDecimal(written), significant);
  return exponent === undefined
    ? number
    : { ...number, style: { notation: "scientific" } };
}

/** A number's digits as a plain decimal, with no exponent. */
export function plainDecimal(written: string): string {
  const [mantissa = "", exponentText = "0"] = written.split("e");
  const exponent = Number(exponentText);
  if (exponent === 0) return mantissa;
  const sign = mantissa.startsWith("-") ? "-" : "";
  const [whole = "", fraction = ""] = mantissa.replace("-", "").split(".");
  const digits = whole + fraction;
  const point = whole.length + exponent;
  const plain =
    point <= 0
      ? `0.${"0".repeat(-point)}${digits}`
      : point >= digits.length
        ? digits + "0".repeat(point - digits.length)
        : `${digits.slice(0, point)}.${digits.slice(point)}`;
  return sign + plain;
}
