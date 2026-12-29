import {
  approximate,
  freeSymbols,
  logBase,
  type Approximate,
  type Integral,
  type Limit,
  type Node,
  type Piecewise,
  type SymbolNode,
  symbolKey,
} from "@bamboo-math/structs";
import { carriedOut } from "./differentiate.js";
import { geometricRatio, ratioMargin } from "./geometric.js";
import { compileTruth, domainTest } from "./holds.js";
import { findLimit } from "./limit.js";
import { integralBetween, integrate } from "./integrate/index.js";
import { maxIndexTerms, termCount, type OverIndex } from "./overIndex.js";
import {
  powerExponent,
  realPower,
  realRoot,
  rootExponent,
} from "./realPower.js";
import type { Scope } from "./scope.js";
import { undefinedTest } from "./undefinedSides.js";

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
 * A compiled piece of an expression: its value given the variables' values,
 * in order, and the values of the names bound around it: the arguments of the
 * lambda it's inside, if any, then the index of each sum or product.
 */
type Compiled = (values: readonly number[], args: readonly number[]) => number;

const constant =
  (n: number): Compiled =>
  () =>
    n;
const noValue = constant(NaN);

/** The bound values outside any lambda, sum or product: none. */
const noArgs: readonly number[] = [];

/** `node`'s value, if it's a number written out. */
const literal = (node: Node): number | undefined =>
  node.kind === "rational"
    ? Number(node.numerator) / Number(node.denominator)
    : undefined;

/**
 * Turns an expression into a JavaScript function of
 * one or more variables that evaluates it in floating point. Compile once and
 * call the function many times, as when sampling a graph.
 *
 * Every other symbol is valued by `scope`. The variables are always the
 * function's arguments, even where `scope` gives them a value, including
 * inside the definitions in `scope`.
 *
 * The function returns `NaN` wherever the expression has no single real
 * value: a symbol or function `scope` doesn't give, division by zero, a
 * logarithm of a negative number, `i`, `±`, a definition in `scope` that
 * refers back to itself, or something that isn't a number, such as an
 * equation or a set. {@link evaluationProblems} tells these apart. Angles are
 * in radians. A negative base to an exact power with an odd denominator is
 * real, as on paper: `(−8)^(1/3)` is `−2`, and `x^(2/3)` has a value for
 * every real `x`.
 *
 * A sum or a product over an index is worked out term by term, so it has a
 * value only between whole bounds, and only with up to 10,000 terms. With no
 * terms, as in `∑_{n=1}^0 n`, a sum is `0` and a product is `1`. A sum to
 * `∞` has a value where its terms are geometric, as in `∑_{n=0}^∞ xⁿ`, and
 * get smaller. Any other sum to `∞` is `NaN`, even one that converges.
 *
 * A piecewise function has the value of its first case whose condition
 * holds, or else its `otherwise`. A condition with an undefined side doesn't
 * hold, as `1/x > 0` doesn't at `0`. The function is `NaN` where no case
 * holds and there's no `otherwise`, and where a condition that comes first
 * can't be told for another reason, such as a symbol with no value.
 *
 * @param variable - The name of the variable the function takes.
 *   Defaults to `"x"`.
 *
 * @example
 * ```ts
 * import { compileFloat } from "@bamboo-math/compute";
 * import { add, multiply, power } from "@bamboo-math/structs";
 *
 * const f = compileFloat(power("x", 2));
 * f(3); // → 9
 *
 * const g = compileFloat(add("x", multiply(2, "y")), {}, ["x", "y"]);
 * g(1, 2); // → 5
 * ```
 */
export function compileFloat(
  node: Node,
  scope?: Scope,
  variable?: string,
): (value: number) => number;
/**
 * Compiles a function of several variables, which
 * takes their values in the order `variables` lists them.
 */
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
    return (...values) => compiled(values, noArgs);
  }
  const compiled = compilerFor(scope, [variables])(node, [], new Set());
  // One array for every call, so a graph's many calls allocate nothing.
  const values = [0];
  return (value) => {
    values[0] = value;
    return compiled(values, noArgs);
  };
}

/**
 * {@link compileFloat} for several variables, taking their values in an
 * array that the caller may fill again for each call, so that a function
 * called many times, as an integrand is, allocates nothing.
 */
export function compileFloatOf(
  node: Node,
  scope: Scope,
  variables: readonly string[],
): (values: readonly number[]) => number {
  const compiled = compilerFor(scope, variables)(node, [], new Set());
  return (values) => compiled(values, noArgs);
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
        return constant(literal(node)!);
      case "approximate":
        return constant(Number(node.value));
      case "symbol": {
        const name = symbolKey(node);
        // The innermost, where a name is bound twice.
        const index = params.lastIndexOf(name);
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
            return args.length === 2
              ? (v, l) => a(v, l) + b(v, l)
              : (v, l) => args.reduce((sum, f) => sum + f(v, l), 0);
          case "multiply":
            return args.length === 2
              ? (v, l) => a(v, l) * b(v, l)
              : (v, l) => args.reduce((product, f) => product * f(v, l), 1);
          case "divide":
            return (v, l) => a(v, l) / b(v, l);
          case "negate":
            return (v, l) => -a(v, l);
          case "power": {
            // An exponent written as a number has its real domain worked
            // out once.
            const exponent = node.args[1]!;
            const value = literal(exponent);
            if (value !== undefined) {
              const real = powerExponent(exponent, value);
              return (v, l) => realPower(a(v, l), real);
            }
            return (v, l) =>
              realPower(a(v, l), powerExponent(exponent, b(v, l)));
          }
          case "root": {
            const index = literal(node.args[1]!);
            if (index !== undefined) {
              const real = rootExponent(index);
              return (v, l) => realPower(a(v, l), real);
            }
            return (v, l) => realRoot(a(v, l), b(v, l));
          }
          case "abs":
            return (v, l) => Math.abs(a(v, l));
          case "sign":
            return (v, l) => Math.sign(a(v, l));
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
      case "integral":
        // An indefinite integral is a family of functions, not a number.
        return node.bounds
          ? compileIntegral({ ...node, bounds: node.bounds }, params, pending)
          : noValue;
      case "summation":
      case "product":
        return compileOverIndex(node, params, pending);
      case "piecewise":
        return compilePiecewise(node, params, pending);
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

  /**
   * A definite integral's value, from `integrate`, found once or at each
   * call as a limit's is.
   */
  const compileIntegral = (
    node: Integral & { bounds: NonNullable<Integral["bounds"]> },
    params: readonly string[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    const outer = [...variables, ...params];
    const isOuter = (s: SymbolNode) => outer.includes(symbolKey(s));
    const depends = freeSymbols(node).some(isOuter);
    const valueIn = (values: Scope) => {
      const found = integrate(node, { scope: values });
      return found.value ? evaluateFloat(found.value, values) : NaN;
    };
    if (!depends) return constant(valueIn(scope));
    const slow: Compiled = (v, l) => {
      const values: Record<string, number | Node> = { ...scope };
      variables.forEach((name, i) => (values[name] = v[i]!));
      params.forEach((name, i) => (values[name] = l[i]!));
      return valueIn(values);
    };
    // The integral is worked out once as a function of its bounds and of
    // the outer variables in it, as in ∫₀ˣ t² dt or ∫₀¹ cos(xt) dt, and
    // integrate is asked only where that can't be trusted.
    const between = integralBetween(node.body, node.variable, scope, outer);
    if (!between) return slow;
    const lower = compile(node.bounds.lower, params, pending);
    const upper = compile(node.bounds.upper, params, pending);
    const values: number[] = [];
    return (v, l) => {
      values.length = 0;
      values.push(...v, ...l);
      return between(lower(v, l), upper(v, l), values) ?? slow(v, l);
    };
  };

  /**
   * A sum or a product, worked out term by term at each call, or by its
   * ratio if it's a geometric sum to infinity.
   */
  const compileOverIndex = (
    node: OverIndex,
    params: readonly string[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    const lower = compile(node.bounds.lower, params, pending);
    const inner = [...params, symbolKey(node.variable)];
    const body = compile(node.body, inner, pending);
    const geometric = geometricRatio(node, scope, [...variables, ...params]);
    if (geometric) {
      const ratio = compile(geometric, params, pending);
      return (v, l) => {
        const from = lower(v, l);
        if (!Number.isInteger(from)) return NaN;
        const [a, r] = [body(v, [...l, from]), ratio(v, l)];
        if (!Number.isFinite(r)) return NaN;
        // Every term is 0, whatever the ratio.
        if (a === 0) return 0;
        return Math.abs(r) < 1 - ratioMargin ? a / (1 - r) : NaN;
      };
    }
    const upper = compile(node.bounds.upper, params, pending);
    const isSum = node.kind === "summation";
    return (v, l) => {
      const [from, to] = [lower(v, l), upper(v, l)];
      if (!Number.isInteger(from) || !Number.isInteger(to)) return NaN;
      if (termCount(from, to) > maxIndexTerms) return NaN;
      const args = [...l, from];
      let total = isSum ? 0 : 1;
      for (let i = from; i <= to; i++) {
        args[l.length] = i;
        const term = body(v, args);
        total = isSum ? total + term : total * term;
      }
      return total;
    };
  };

  /**
   * The value of the first case that holds. One with an undefined side
   * doesn't hold, but one that can't be told for another reason leaves the
   * whole without a value.
   */
  const compilePiecewise = (
    node: Piecewise,
    params: readonly string[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    // Innermost first, as the names bound twice are looked up.
    const names = [...params].reverse().concat(variables);
    const cases = node.cases.map(({ value, condition }) => ({
      condition,
      value: compile(value, params, pending),
      test: compileTruth<Parameters<Compiled>>(condition, (side) => ({
        value: compile(side, params, pending),
        inDomain: () => {
          const test = domainTest(side, scope, names);
          return (v, l) => test(...[...l].reverse(), ...v);
        },
      })),
    }));
    const otherwise = node.otherwise
      ? compile(node.otherwise, params, pending)
      : noValue;
    // Compiled the first time a condition can't be told.
    const undefinedTests: ReturnType<typeof undefinedTest>[] = [];
    return (v, l) => {
      for (const [i, { value, test, condition }] of cases.entries()) {
        const holding = test(v, l);
        if (holding) return value(v, l);
        if (holding === undefined) {
          const isUndefined = (undefinedTests[i] ??= undefinedTest(
            condition,
            scope,
            variables,
            params,
          ));
          if (!isUndefined(...[...l].reverse(), ...v)) return NaN;
        }
      }
      return otherwise(v, l);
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
 * Works out the value of an expression in floating
 * point, with every symbol valued by `scope`.
 *
 * Returns `NaN` where there's no single real value, for the same reasons as
 * {@link compileFloat}. To evaluate the same expression at many points,
 * compile it once with {@link compileFloat} instead. For an exact answer,
 * such as `√2/2` rather than `0.7071…`, use {@link evaluateExact}.
 *
 * @example
 * ```ts
 * import { evaluateFloat } from "@bamboo-math/compute";
 * import { add, divide } from "@bamboo-math/structs";
 *
 * evaluateFloat(add("x", 1), { x: 2 }); // → 3
 * evaluateFloat(divide(1, 0)); // → NaN
 * ```
 */
export function evaluateFloat(node: Node, scope: Scope = {}): number {
  return compilerFor(scope, [])(node, [], new Set())(noArgs, noArgs);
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
  const number = approximate(written, significant);
  return exponent === undefined
    ? number
    : { ...number, style: { notation: "scientific" } };
}
