import {
  apply,
  children,
  call,
  constants,
  derivative,
  equals,
  freeSymbols,
  functionDerivative,
  identical,
  integer,
  root,
  substitute,
  substituteAll,
  subtract,
  symbol,
  withStyle,
  type Call,
  type Node,
  type Summation,
  type SymbolNode,
  symbolKey,
} from "@bamboo-math/structs";
import { cancel } from "./cancel.js";
import { deriveCases } from "./casesDerivative.js";
import { expand } from "./expand.js";
import { inline } from "./inline.js";
import { tidied } from "./likeTerms.js";
import { isNumber, one, over, pow, sum, times, zero } from "./building.js";
import { negated, styledRational } from "./output.js";
import { isRational } from "./polynomial.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";
import { rewriteBottomUp } from "./walk.js";

// Symbolic differentiation by the rules: sum, product, quotient, power and
// chain, and a table for each known function. Results are built with small
// constructors that fold numbers and drop zeros and ones as they go, so
// d/dx sin(x²) is 2x cos(x²), not cos(x²) · (2 · x^1).

/** Options for {@link differentiate}. */
export interface DifferentiateOptions {
  /**
   * Definitions of letters and functions the expression uses. If `f` is defined
   * as `t ↦ t²`, then `f(3x)` has the derivative `18x`. Without a definition,
   * the derivative of `f(x)` is written `f′(x)`. A letter you give a plain
   * number stays a letter in the result.
   */
  readonly scope?: Scope;
  /**
   * The names of letters that change as the variable does, such as `["y"]`.
   * This is for implicit differentiation, where `y` depends on `x` but you
   * don't have a formula for it. The derivative of `y` is then written `dy/dx`,
   * and every other letter is treated as a constant.
   *
   * If you leave this out, it depends on what you're differentiating. In an
   * expression, all other letters are constants. In an equation or inequality,
   * they all depend on the variable, so `y = ax` gives `dy/dx = x · da/dx + a`.
   * Pass `["y"]` to keep `a` constant and get `dy/dx = a`.
   */
  readonly dependent?: readonly string[];
}

/** `exponent − 1`, worked out when it's a number. */
const lessOne = (exponent: Node): Node =>
  isRational(exponent)
    ? styledRational(Q.sub(Q.qOf(exponent), Q.ONE), [exponent])
    : subtract(exponent, one());

/** `fn(arg)`, written as `like` was: with or without parentheses. */
const callLike = (like: Call, fn: Node, arg: Node): Node => ({
  ...like,
  function: fn,
  args: [arg],
});

/** `fn(arg)²`, written `fn² arg` as in sec²x. */
const squared = (like: Call, fn: Node, arg: Node): Node =>
  apply("power", [callLike(like, fn, arg), integer(2)], {
    onFunction: true,
  });

// The rules.

/**
 * The derivative of `node` in `variable`, by the rules, with every
 * definition already written out and derivatives carried out.
 */
function derive(
  node: Node,
  variable: SymbolNode,
  dependent: readonly string[],
): Node {
  const d = (n: Node) => derive(n, variable, dependent);
  const has = (n: Node) =>
    freeSymbols(n).some(
      (s) => equals(s, variable) || dependent.includes(symbolKey(s)),
    ) || containsDerivative(n);
  if (!has(node)) return zero();

  switch (node.kind) {
    case "symbol":
      // The variable itself; anything else here depends on it.
      if (equals(node, variable)) return one();
      return withStyle(derivative(node, variable), { notation: "fraction" });
    case "derivative":
      // A derivative left as written, of a symbol, differentiated again.
      return { ...node, variables: [...node.variables, variable] };
    case "relation":
      return { ...node, operands: node.operands.map(d) };
    case "system":
      return {
        ...node,
        relations: node.relations.map((r) => ({
          ...r,
          operands: r.operands.map(d),
        })),
      };
    case "tuple":
      return { ...node, elements: node.elements.map(d) };
    case "vector":
      return { ...node, entries: node.entries.map(d) };
    case "matrix":
      return { ...node, rows: node.rows.map((row) => row.map(d)) };
    case "apply":
      return deriveApply(node.operator, node.args, d, has, node);
    case "call":
      return deriveCall(node, d, has);
    case "summation":
      return deriveSum(node, variable, dependent, has);
    case "piecewise": {
      if (!node.cases.some(({ condition }) => has(condition))) {
        return {
          ...node,
          cases: node.cases.map((c) => ({ ...c, value: d(c.value) })),
          ...(node.otherwise && { otherwise: d(node.otherwise) }),
        };
      }
      const dependsOnOthers = node.cases.some(
        ({ condition }) =>
          containsDerivative(condition) ||
          freeSymbols(condition).some((s) => dependent.includes(symbolKey(s))),
      );
      if (dependsOnOthers) {
        throw new TypeError(
          "Can't differentiate a piecewise whose conditions contain a symbol that depends on the variable.",
        );
      }
      return deriveCases(node, variable, d);
    }
    default:
      throw new TypeError(
        `Can't differentiate a ${node.kind}${["limit", "product"].includes(node.kind) ? " yet" : ""}.`,
      );
  }
}

/**
 * A sum over an index, term by term: d/dx ∑ xⁿ/n! is ∑ n xⁿ⁻¹/n!. The first
 * term is left out where its derivative is 0, as the one of a constant is, so
 * that the result has a value everywhere the sum does: 0 · x⁻¹ has none at 0.
 */
function deriveSum(
  node: Summation,
  variable: SymbolNode,
  dependent: readonly string[],
  has: (n: Node) => boolean,
): Node {
  const { lower, upper } = node.bounds;
  if (has(lower) || has(upper) || equals(node.variable, variable)) {
    throw new TypeError(
      "Can't differentiate a sum whose bounds have the variable in them.",
    );
  }
  // The index is its own inside the sum, whatever its name means outside.
  const outer = dependent.filter((name) => name !== symbolKey(node.variable));
  const d = (n: Node) => tidied(derive(n, variable, outer));
  const body = d(node.body);
  if (isNumber(body, 0n)) return zero();
  if (!isRational(lower) || lower.denominator !== "1") return { ...node, body };
  const first = d(substitute(node.body, node.variable, lower));
  const from = isNumber(first, 0n)
    ? integer(BigInt(lower.numerator) + 1n)
    : lower;
  return { ...node, bounds: { lower: from, upper }, body };
}

/** Whether a derivative is written anywhere in `n`. */
const containsDerivative = (n: Node): boolean =>
  n.kind === "derivative" ||
  (n.kind === "call" && n.function.kind === "functionDerivative") ||
  children(n).some(([child]) => containsDerivative(child));

function deriveApply(
  operator: string,
  args: readonly Node[],
  d: (n: Node) => Node,
  has: (n: Node) => boolean,
  node: Node,
): Node {
  const [a, b] = args as [Node, Node];
  switch (operator) {
    case "add":
      return sum(...args.map(d));
    case "negate":
      return negated(d(a));
    case "plusMinus":
      return apply("plusMinus", args.map(d));
    case "multiply":
      // The product rule: each factor differentiated in turn, in place.
      return sum(
        ...args.map((_, i) =>
          times(...args.map((factor, j) => (j === i ? d(factor) : factor))),
        ),
      );
    case "divide": {
      if (!has(b)) return over(d(a), b);
      const bottom = pow(b, integer(2));
      if (!has(a)) return over(negated(times(a, d(b))), bottom);
      // The quotient rule, with the numerator multiplied out and like
      // terms combined.
      const top = sum(times(d(a), b), negated(times(a, d(b))));
      return over(tidyNumerator(top), bottom);
    }
    case "power": {
      if (!has(b)) {
        // The power rule, with the chain rule.
        return times(b, pow(a, lessOne(b)), d(a));
      }
      if (!has(a)) {
        const growth =
          a.kind === "constant" && a.name === "e"
            ? []
            : [call(constants.ln, a)];
        return times(node, ...growth, d(b));
      }
      // a^b = e^(b ln a), so its derivative is a^b (b′ ln a + b a′/a).
      const lnA = call.bare(constants.ln, a);
      return times(
        node,
        sum(times(d(b), lnA), cancel(over(times(b, d(a)), a))),
      );
    }
    case "root": {
      // ⁿ√a = a^(1/n): a′ / (n ⁿ√a^(n − 1)).
      if (has(b)) {
        throw new TypeError("Can't differentiate a root whose index varies.");
      }
      return over(d(a), times(b, pow(node, lessOne(b))));
    }
    case "abs":
      return over(times(a, d(a)), node);
    case "sign":
      // Flat on each side of 0, where it jumps.
      return integer(0);
    default:
      throw new TypeError(`Can't differentiate ${operator}.`);
  }
}

/** A quotient rule's numerator, multiplied out with like terms combined. */
function tidyNumerator(top: Node): Node {
  return tidied(expand(top));
}

function deriveCall(
  node: Call,
  d: (n: Node) => Node,
  has: (n: Node) => boolean,
): Node {
  const fn = node.function;
  const [u] = node.args;
  if (!u) throw new TypeError("Can't differentiate a function with no input.");
  const du = d(u);
  if (fn.kind === "constant") {
    const c = constants;
    const like = (name: keyof typeof c) => callLike(node, c[name], u);
    const base = node.args[1];
    switch (fn.name) {
      case "sin":
        return times(du, like("cos"));
      case "cos":
        return negated(times(du, like("sin")));
      case "tan":
        return times(du, squared(node, c.sec, u));
      case "sec":
        return times(du, like("sec"), like("tan"));
      case "csc":
        return negated(times(du, like("csc"), like("cot")));
      case "cot":
        return negated(times(du, squared(node, c.csc, u)));
      case "arcsin":
        return over(du, root(sum(one(), negated(pow(u, integer(2)))), 2));
      case "arccos":
        return negated(
          over(du, root(sum(one(), negated(pow(u, integer(2)))), 2)),
        );
      case "arctan":
        return over(du, sum(one(), pow(u, integer(2))));
      case "sinh":
        return times(du, like("cosh"));
      case "cosh":
        return times(du, like("sinh"));
      case "tanh":
        return times(du, squared(node, c.sech, u));
      case "sech":
        return negated(times(du, like("sech"), like("tanh")));
      case "csch":
        return negated(times(du, like("csch"), like("coth")));
      case "coth":
        return negated(times(du, squared(node, c.csch, u)));
      case "ln":
        return over(du, u);
      case "log": {
        const b = base ?? integer(10);
        // A base with the variable in it: log_b u = ln u / ln b.
        if (base && has(base)) {
          return d(
            apply("divide", [call.bare(c.ln, u), call.bare(c.ln, base)]),
          );
        }
        return over(du, times(u, call(c.ln, b)));
      }
      case "exp":
        return times(du, node);
    }
    throw new TypeError(`Can't differentiate ${fn.name}.`);
  }
  if (node.args.length !== 1) {
    throw new TypeError(
      "Can't differentiate a function of several inputs without its definition.",
    );
  }
  // A function with no definition: f(u)′ = f′(u) u′.
  const next =
    fn.kind === "functionDerivative"
      ? { ...fn, order: fn.order + 1 }
      : functionDerivative(fn);
  return times(du, { ...node, function: next });
}

// Carrying out derivatives written in a tree.

/**
 * `node` with each derivative written in it carried out, innermost first,
 * by the rules alone: definitions must already be written out. A
 * derivative of a lone symbol that isn't its variable, such as `dy/dx`,
 * names a quantity, and is left as written.
 */
export function carryOut(node: Node): Node {
  return rewriteBottomUp(node, (n) => {
    if (n.kind === "derivative") {
      if (
        n.body.kind === "symbol" &&
        !n.variables.some((v) => equals(v, n.body))
      ) {
        return n;
      }
      return n.variables.reduce<Node>(
        (body, v) => tidied(derive(body, v, [])),
        n.body,
      );
    }
    if (n.kind === "call" && n.function.kind === "functionDerivative") {
      const fd = n.function;
      const lambda = asLambda(fd.function);
      if (!lambda || lambda.params.length !== n.args.length) return n;
      if (lambda.params.length !== 1) return n;
      const [param] = lambda.params as [SymbolNode];
      let body = lambda.body;
      for (let i = 0; i < fd.order; i++) body = tidied(derive(body, param, []));
      return tidied(substituteAll(body, [[param, n.args[0]!]]));
    }
    return n;
  });
}

/** A known function or lambda as a lambda of one parameter, `t ↦ sin t`. */
function asLambda(fn: Node) {
  if (fn.kind === "lambda") return fn;
  if (fn.kind !== "constant") return undefined;
  const t = symbol("t");
  return { kind: "lambda" as const, params: [t], body: call(fn, t) };
}

/** Whether `node` is an equation, inequality or system of them. */
const isRelation = (node: Node) =>
  node.kind === "relation" || node.kind === "system";

/** `before` itself where `after` is the same tree written the same way. */
const sameOr = (before: Node, after: Node) =>
  identical(before, after) ? before : after;

/**
 * Finds the derivative of an expression. For example, the derivative of `x³` is
 * `3x²`, and the derivative of `sin(x²)` is `2x cos(x²)`.
 *
 * Other letters are treated as constants, so `ax²` gives `2ax`. The result is
 * tidied a little, but not factored, and fractions in it aren't reduced. Use
 * {@link factor} or {@link cancel} on it for that.
 *
 * You can also differentiate an equation, such as `x² + y² = 1`. This is
 * implicit differentiation: both sides are differentiated, and `y` is assumed
 * to depend on `x`, so `dy/dx` appears in the result. Every letter besides the
 * variable is treated this way unless you list the ones you want in the
 * `dependent` option.
 *
 * Some kinds of math have rules of their own:
 *
 * - **Vectors and tuples** are differentiated entry by entry.
 * - **Sums over a range** are differentiated term by term, so `∑_{n=0}^∞ xⁿ`
 *   gives `∑_{n=1}^∞ n xⁿ⁻¹`. A sum of up to 100 terms between whole numbers is
 *   written out in full.
 * - **Piecewise functions** are differentiated case by case. Where one case
 *   meets the next, there's a derivative only if the slopes on both sides
 *   agree, so the derivative of `x` for `x ≥ 0` and `−x` for `x < 0` has no
 *   value at `0`. It also has none where that can't be checked, as at `a` in
 *   the condition `x < a`.
 * - **Derivatives already in the expression** are worked out first.
 *
 * @param node - The expression or equation, as a struct (an object that
 *   describes what math means).
 * @param variable - The variable to differentiate with respect to, usually as
 *   its name, such as `"x"`.
 * @param options - Definitions of functions, and which letters depend on the
 *   variable. Often left out.
 * @returns The derivative, as a new struct.
 * @throws {TypeError} If it doesn't know how to differentiate something, such
 *   as a factorial, a limit, or a sum with the variable in its bounds. Also if
 *   a definition in the scope refers back to itself.
 *
 * @example
 * ```ts
 * import { differentiate } from "@bamboo-math/compute";
 * import { add, eq, power } from "@bamboo-math/structs";
 *
 * // x³
 * differentiate(power("x", 3), "x"); // → 3x²
 *
 * // x² + y² = 1
 * differentiate(eq(add(power("x", 2), power("y", 2)), 1), "x");
 * // → 2x + 2y · dy/dx = 0
 * ```
 */
export function differentiate(
  node: Node,
  variable: SymbolNode | string,
  options?: DifferentiateOptions,
): Node;
/**
 * Works out the derivatives that are written in an expression. If it contains
 * `d/dx x³`, that part becomes `3x²`. If it contains `f′(2)` and `f` is defined
 * in the scope, that part becomes a number. Use this when someone has typed the
 * derivative notation themselves.
 *
 * `dy/dx` on its own is left as it is, since there's nothing to work out.
 *
 * @param node - The expression with derivatives in it, as a struct.
 * @param options - Usually just `scope`, with the definitions of any functions.
 * @returns A new struct, or the same object you passed in if there were no
 *   derivatives to work out.
 * @throws {TypeError} For the same reasons as when you pass a variable.
 */
export function differentiate(node: Node, options?: DifferentiateOptions): Node;
export function differentiate(
  node: Node,
  variableOrOptions?: SymbolNode | string | DifferentiateOptions,
  maybeOptions: DifferentiateOptions = {},
): Node {
  const given =
    typeof variableOrOptions === "string" ||
    (typeof variableOrOptions === "object" && "kind" in variableOrOptions)
      ? variableOrOptions
      : undefined;
  const options =
    given === undefined
      ? ((variableOrOptions as DifferentiateOptions | undefined) ?? {})
      : maybeOptions;
  const scope = options.scope ?? {};
  const written = (n: Node, hidden: readonly string[]) => {
    const inlined = inline(n, scope, hidden);
    if (!inlined) {
      throw new TypeError("A definition refers back to itself.");
    }
    return carryOut(inlined);
  };

  if (given === undefined) {
    // Only the derivatives in the tree are written out and carried out.
    return rewriteBottomUp(node, (n) =>
      n.kind === "derivative" ||
      (n.kind === "call" && n.function.kind === "functionDerivative")
        ? sameOr(n, written(n, []))
        : n,
    );
  }
  const v = typeof given === "string" ? symbol(given) : given;
  if (options.dependent === undefined && isRelation(node)) {
    // An equation relates its symbols, so each one depends on the variable:
    // y = x + 2 gives dy/dx = 1, not 0 = 1.
    const ready = written(node, [symbolKey(v)]);
    const dependent = freeSymbols(ready)
      .filter((s) => !equals(s, v))
      .map(symbolKey);
    return tidied(derive(ready, v, dependent));
  }
  const dependent = options.dependent ?? [];
  const ready = written(node, [symbolKey(v), ...dependent]);
  return tidied(derive(ready, v, dependent));
}

/**
 * A derivative, or a call of a function's derivative, carried out with the
 * definitions in `scope` written out first, except the symbols in `hidden`.
 * Nothing when it can't be, or when what's left still has a derivative in
 * it, such as `dy/dx`. For evaluating: `compileFloat`, `evaluateExact` and
 * `evaluationProblems` see a derivative as what this gives.
 */
export function carriedOut(
  node: Node,
  scope: Scope,
  hidden: readonly string[],
): Node | undefined {
  try {
    const inlined = inline(node, scope, hidden);
    if (!inlined) return undefined;
    const out = carryOut(inlined);
    return containsDerivative(out) ? undefined : out;
  } catch (error) {
    if (error instanceof TypeError) return undefined;
    throw error;
  }
}
