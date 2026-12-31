import {
  approximate,
  freeSymbols,
  logBase,
  type Approximate,
  type Integral,
  type Lambda,
  type Limit,
  type Node,
  type Piecewise,
  type SymbolNode,
  symbolKey,
} from "@bamboo-math/structs";
import { carriedOut } from "./differentiate.js";
import { exactNumber } from "./exact.js";
import { exactOf, type ExactNumber } from "./exactNumber.js";
import { geometricRatio, ratioMargin } from "./geometric.js";
import { compileTruth, domainTest } from "./holds.js";
import { findLimit } from "./limit.js";
import { integralBetween, integrate } from "./integrate/index.js";
import { maxIndexTerms, termCount, type OverIndex } from "./overIndex.js";
import * as Q from "./q.js";
import {
  floatExponent,
  knownExponent,
  realPower,
  realRoot,
  rootExponent,
  type RealExponent,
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

/** A name bound around a piece of an expression: a lambda's or an index. */
interface Param {
  readonly name: string;
  /**
   * What a lambda's argument is exactly, if that's known and doesn't depend on
   * the variables, or that it's an index, which is always whole.
   */
  readonly exact?: ExactNumber | "index";
}

const namesOf = (params: readonly Param[]) => params.map(({ name }) => name);

/** Where `name` is among `params`: the innermost, where it's bound twice. */
const placeOf = (name: string, params: readonly Param[]) =>
  namesOf(params).lastIndexOf(name);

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
 * Turns an expression into a fast JavaScript function. Compile `x²` once, and
 * you get a function you can call with `3` to get `9`.
 *
 * Use it when you need the value at many points, such as to draw a graph or
 * fill in a table. For a single value, {@link evaluateFloat} is simpler. If
 * you're drawing a curve, {@link compileCurve} does the sampling for you.
 *
 * The function returns `NaN` when the expression has no real value for the
 * input. That includes the square root or logarithm of a negative number, and
 * anything that isn't a number, such as an equation, a set, `i` or `±`. It also
 * returns `NaN` if a letter has no value, or a definition in `scope` refers
 * back to itself. To check for those mistakes in advance, use
 * {@link evaluationProblems}.
 *
 * It calculates with ordinary JavaScript numbers, so small rounding errors are
 * normal, and `1/x` at `0` gives `Infinity`, as in JavaScript. Angles are in
 * radians.
 *
 * - **Roots of negative numbers:** a negative number to a power such as `1/3`
 *   or `2/3` has a value, as it does on paper, so `(−8)^(1/3)` is `−2`. The
 *   power must be exactly a fraction with an odd denominator, but it can be
 *   worked out, as `1/n` is when `scope` says `n` is `3`. With the variable in
 *   the power, as in `(−8)^x`, only whole powers have a value.
 * - **Sums and products over a range**, such as `∑_{n=1}^10 n`, are added up
 *   term by term. The bounds must be whole numbers, with at most 10,000 terms.
 *   With no terms, a sum is `0` and a product is `1`.
 * - **Endless sums** have a value only if they're geometric, as `∑_{n=0}^∞ xⁿ`
 *   is, and their terms shrink. Any other gives `NaN`, even if it approaches a
 *   number.
 * - **Piecewise functions** have the value of the first case whose condition is
 *   true, or else of `otherwise`. A condition that has no value at that point,
 *   such as `1/x > 0` at `0`, counts as not true. If no case applies, or a
 *   condition can't be tested because a letter has no value, you get `NaN`.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means).
 * @param scope - The values of any other letters, such as `{ a: 2 }`. They're
 *   fixed when you compile. A value given here for the variable itself is
 *   ignored.
 * @param variable - The name of the variable the function takes. Defaults to
 *   `"x"`.
 * @returns A function that takes the variable's value and returns the
 *   expression's.
 *
 * @example
 * ```ts
 * import { compileFloat } from "@bamboo-math/compute";
 * import { add, multiply, power } from "@bamboo-math/structs";
 *
 * // x²
 * const f = compileFloat(power("x", 2));
 * f(3); // → 9
 *
 * // x + 2y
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
 * Makes a function of several variables. Pass their names in a list, and the
 * function takes their values in the same order.
 *
 * @param node - The expression, as a struct.
 * @param scope - The values of any other letters. Pass `{}` if there are none.
 * @param variables - The names of the variables, such as `["x", "y"]`, in the
 *   order the function should take them.
 * @returns A function that takes each variable's value and returns the
 *   expression's.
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

/** A key for a parameter's exact value, the same for equal ones. */
const keyOfExact = (exact: Param["exact"]) =>
  typeof exact === "object"
    ? exact.map(({ q, pi, r }) => `${q.n}/${q.d}π${pi}√${r}`).join("+") || "0"
    : "";

/** The compiler for one scope and its variables, with each definition compiled once. */
function compilerFor(scope: Scope, variables: readonly string[]) {
  const definitions = new Map<string, Compiled>();
  const functions = new Map<string, { arity: number; body: Compiled }>();
  // The variables hide what the scope gives them, inside definitions too.
  const known: Scope = Object.fromEntries(
    Object.entries(scope).filter(([name]) => !variables.includes(name)),
  );

  const compile = (
    node: Node,
    params: readonly Param[],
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
        const index = placeOf(name, params);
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
            const exponent = exponentAt(node.args[1]!, params, pending);
            if (!exponent) {
              return (v, l) => realPower(a(v, l), floatExponent(b(v, l)));
            }
            if (typeof exponent !== "function") {
              return (v, l) => realPower(a(v, l), exponent);
            }
            return (v, l) => {
              const [base, value] = [a(v, l), b(v, l)];
              // Only a root of a negative needs more than the exponent's float.
              const isPlain = base >= 0 || Number.isInteger(value);
              const exact = isPlain ? undefined : exponent(l);
              return realPower(base, exact ?? floatExponent(value));
            };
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
        const body = functionBody(fn, node.args, params, pending);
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
   * `node`'s exact value, given the values of the names bound around it, or
   * nothing if it has none or depends on a variable or an argument that does.
   * With an index in it, it's a function of the bound values.
   */
  const exactlyAt = (
    node: Node,
    params: readonly Param[],
    pending: ReadonlySet<string>,
  ):
    | ExactNumber
    | ((args: readonly number[]) => ExactNumber | undefined)
    | undefined => {
    const locals = new Map<string, ExactNumber>();
    const indexes: [name: string, place: number][] = [];
    for (const s of freeSymbols(node)) {
      const name = symbolKey(s);
      const place = placeOf(name, params);
      if (place < 0) {
        if (variables.includes(name)) return undefined;
        continue;
      }
      const { exact } = params[place]!;
      if (!exact) return undefined;
      if (exact === "index") indexes.push([name, place]);
      else locals.set(name, exact);
    }
    const valueIn = (values: ReadonlyMap<string, ExactNumber>) => {
      const value = exactNumber(node, known, values, pending);
      return "reason" in value ? undefined : value;
    };
    if (indexes.length === 0) return valueIn(locals);
    return (args) => {
      const values = new Map(locals);
      for (const [name, place] of indexes) {
        values.set(name, exactOf(Q.q(BigInt(args[place]!))));
      }
      return valueIn(values);
    };
  };

  /**
   * A power's exponent as it's known exactly, or nothing if only its value in
   * floating point is. With an index in it, it's a function of the bound
   * values, which works out the exponent for each value of the index once.
   */
  const exponentAt = (
    node: Node,
    params: readonly Param[],
    pending: ReadonlySet<string>,
  ):
    | RealExponent
    | ((args: readonly number[]) => RealExponent | undefined)
    | undefined => {
    const exact = exactlyAt(node, params, pending);
    if (typeof exact !== "function") return exact && knownExponent(exact);
    const found = new Map<string, RealExponent | undefined>();
    const indexes = params.flatMap((p, i) => (p.exact === "index" ? [i] : []));
    return (args) => {
      const key = indexes.map((i) => args[i]).join();
      if (!found.has(key)) {
        // A sum over a range that moves with the variables never repeats.
        if (found.size >= maxIndexTerms) found.clear();
        const value = exact(args);
        found.set(key, value && knownExponent(value));
      }
      return found.get(key);
    };
  };

  /**
   * A derivative compiled as what it is once carried out, which sees the
   * variables and the lambda parameters around it, not the scope's values
   * for them.
   */
  const compileDerivative = (
    node: Node,
    params: readonly Param[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    const out = carriedOut(node, scope, [...variables, ...namesOf(params)]);
    return out ? compile(out, params, pending) : noValue;
  };

  /**
   * A limit's value, from `findLimit`: found once if it doesn't depend on
   * the variables or the lambda parameters around it, and otherwise at
   * each call, with their values in the scope.
   */
  const compileLimit = (node: Limit, params: readonly Param[]): Compiled => {
    const outer = [...variables, ...namesOf(params)];
    const depends = freeSymbols(node).some((s) => outer.includes(symbolKey(s)));
    const valueIn = (values: Scope) => {
      const found = findLimit(node, { scope: values });
      return found.value ? evaluateFloat(found.value, values) : NaN;
    };
    if (!depends) return constant(valueIn(scope));
    return (v, l) => {
      const values: Record<string, number | Node> = { ...scope };
      variables.forEach((name, i) => (values[name] = v[i]!));
      params.forEach(({ name }, i) => (values[name] = l[i]!));
      return valueIn(values);
    };
  };

  /**
   * A definite integral's value, from `integrate`, found once or at each
   * call as a limit's is.
   */
  const compileIntegral = (
    node: Integral & { bounds: NonNullable<Integral["bounds"]> },
    params: readonly Param[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    const outer = [...variables, ...namesOf(params)];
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
      params.forEach(({ name }, i) => (values[name] = l[i]!));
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
    params: readonly Param[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    const lower = compile(node.bounds.lower, params, pending);
    const inner: Param[] = [
      ...params,
      { name: symbolKey(node.variable), exact: "index" },
    ];
    const body = compile(node.body, inner, pending);
    const geometric = geometricRatio(node, scope, [
      ...variables,
      ...namesOf(params),
    ]);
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
    params: readonly Param[],
    pending: ReadonlySet<string>,
  ): Compiled => {
    // Innermost first, as the names bound twice are looked up.
    const names = namesOf(params).reverse().concat(variables);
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
            namesOf(params),
          ));
          if (!isUndefined(...[...l].reverse(), ...v)) return NaN;
        }
      }
      return otherwise(v, l);
    };
  };

  /**
   * A function's compiled body and arity, if `fn` names or is a lambda, for
   * when it's called with `args`.
   */
  const functionBody = (
    fn: Node,
    args: readonly Node[],
    params: readonly Param[],
    pending: ReadonlySet<string>,
  ): { arity: number; body: Compiled } | undefined => {
    /** The lambda's parameters, with the arguments that are known exactly. */
    const paramsOf = (lambda: Lambda): Param[] =>
      lambda.params.map((param, i) => {
        const name = symbolKey(param);
        const exact = args[i] && exactlyAt(args[i], params, pending);
        return exact && typeof exact !== "function"
          ? { name, exact }
          : { name };
      });
    if (fn.kind === "lambda") {
      return {
        arity: fn.params.length,
        body: compile(fn.body, paramsOf(fn), pending),
      };
    }
    if (fn.kind !== "symbol") return undefined;
    const name = symbolKey(fn);
    const given = scope[name];
    if (placeOf(name, params) >= 0 || variables.includes(name))
      return undefined;
    if (given === undefined || typeof given === "number") return undefined;
    if (given.kind !== "lambda" || pending.has(name)) return undefined;
    // Compiled once for each set of arguments that are known exactly.
    const inner = paramsOf(given);
    const key = [name, ...inner.map(({ exact }) => keyOfExact(exact))].join();
    let compiled = functions.get(key);
    if (!compiled) {
      compiled = {
        arity: given.params.length,
        body: compile(given.body, inner, new Set(pending).add(name)),
      };
      functions.set(key, compiled);
    }
    return compiled;
  };

  return compile;
}

/**
 * Calculates the value of an expression as an ordinary JavaScript number. For
 * example, `x + 1` with `x = 2` gives `3`.
 *
 * - To evaluate the same expression at many points, use {@link compileFloat},
 *   which is much faster than calling this each time.
 * - To get an exact answer, such as `√2/2` instead of `0.7071…`, use
 *   {@link evaluateExact}.
 *
 * It returns `NaN` when there's no real value, such as for `√(−1)`, and when
 * `scope` is missing a letter. Dividing by zero works as it does in JavaScript,
 * so `1/0` gives `Infinity`. Angles are in radians. {@link compileFloat}
 * describes the finer points, which are the same for both, and
 * {@link evaluationProblems} can tell you what's missing.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means).
 * @param scope - The values of the letters in the expression, such as
 *   `{ x: 2 }`.
 *
 * @example
 * ```ts
 * import { evaluateFloat } from "@bamboo-math/compute";
 * import { add, sqrt } from "@bamboo-math/structs";
 *
 * evaluateFloat(add("x", 1), { x: 2 }); // → 3
 * evaluateFloat(sqrt(2)); // → 1.4142135623730951
 * evaluateFloat(sqrt(-1)); // → NaN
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
