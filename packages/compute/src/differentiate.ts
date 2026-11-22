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
  substituteAll,
  symbol,
  withStyle,
  type Call,
  type Node,
  type SymbolNode,
  symbolKey,
} from "@math-libraries/structs";
import { simplifyArithmetic } from "./arithmetic.js";
import { cancel } from "./cancel.js";
import { expand } from "./expand.js";
import { inline } from "./inline.js";
import { combineLikeTerms } from "./likeTerms.js";
import { asFactor, negated, product, styledRational, sumOf } from "./output.js";
import { isRational, isSum, termsOf } from "./polynomial.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";
import { rewriteBottomUp } from "./walk.js";

// Symbolic differentiation by the rules: sum, product, quotient, power and
// chain, and a table for each known function. Results are built with small
// constructors that fold numbers and drop zeros and ones as they go, so
// d/dx sin(x²) is 2x cos(x²), not cos(x²) · (2 · x^1).

export interface DifferentiateOptions {
  /**
   * Definitions and functions to write out first: `f(3x)` with
   * `f(t) = t²` has derivative 18x. Without one, a function that isn't
   * known has its derivative as `f′`, by the chain rule.
   */
  readonly scope?: Scope;
  /**
   * Symbols that depend on the variable, whose derivatives stay as
   * written, `dy/dx`: what implicit differentiation needs. Every other
   * symbol is a constant.
   */
  readonly dependent?: readonly string[];
}

// Building results tidily.

const zero = () => integer(0);
const one = () => integer(1);
const isNumber = (node: Node, value: bigint) =>
  isRational(node) && Q.eqQ(Q.qOf(node), Q.q(value));

/** Whether `node` is written with a leading minus sign. */
function isNegative(node: Node): boolean {
  if (isRational(node)) return Q.isNegative(Q.qOf(node));
  if (node.kind !== "apply") return false;
  if (node.operator === "negate") return true;
  if (node.operator === "multiply" || node.operator === "divide") {
    return isNegative(node.args[0]!);
  }
  return false;
}

/** The sum of `terms`, zeros dropped, with `−` for negative ones. */
function sum(...terms: Node[]): Node {
  const all = terms
    .flatMap((t) => termsOf(t))
    .filter((t) => !isNumber(t.node, 0n))
    .map((t) =>
      isNegative(t.node) ? { node: negated(t.node), negative: !t.negative } : t,
    );
  if (all.length === 0) return zero();
  return sumOf(all);
}

/** Numbers first, then symbols and their powers, then sums, then the rest. */
function rank(node: Node): number {
  if (isRational(node)) return 0;
  const base =
    node.kind === "apply" && node.operator === "power" ? node.args[0]! : node;
  if (base.kind === "symbol") return 1;
  if (isSum(base)) return 2;
  return 3;
}

/**
 * The product of `factors`: numbers multiplied together in front, ones
 * dropped, signs taken out, and zero if any factor is.
 */
function times(...factors: Node[]): Node {
  let coefficient = Q.ONE;
  const rest: Node[] = [];
  const walk = (n: Node) => {
    if (isRational(n)) {
      coefficient = Q.mul(coefficient, Q.qOf(n));
    } else if (n.kind === "apply" && n.operator === "negate") {
      coefficient = Q.neg(coefficient);
      walk(n.args[0]!);
    } else if (n.kind === "apply" && n.operator === "multiply") {
      n.args.forEach(walk);
    } else rest.push(asFactor(n));
  };
  factors.forEach(walk);
  if (Q.isZero(coefficient)) return zero();
  const sorted = rest
    .map((node, i) => ({ node, i }))
    .sort((a, b) => rank(a.node) - rank(b.node) || a.i - b.i)
    .map((f) => f.node);
  const magnitude = Q.absQ(coefficient);
  const all = Q.isOne(magnitude)
    ? sorted
    : [styledRational(magnitude), ...sorted];
  const node = all.length === 0 ? one() : product(all);
  return Q.isNegative(coefficient) ? negated(node) : node;
}

/** `top / bottom`, or `top` alone over 1, with any sign in front. */
function over(top: Node, bottom: Node): Node {
  if (isNumber(top, 0n)) return zero();
  // Numbers on both sides reduce to lowest terms, with the sign on top:
  // 2x/(2√u) is x/√u, and −(sin x/cos x) is −sin x/cos x.
  const [a, restTop] = coefficientOf(top);
  const [b, restBottom] = coefficientOf(bottom);
  const ratio = Q.div(a, b);
  const up = times(styledRational(Q.q(ratio.n)), restTop);
  const down = times(styledRational(Q.q(ratio.d)), restBottom);
  if (isNumber(down, 1n)) return up;
  if (isRational(up)) {
    if (isRational(down)) return styledRational(ratio);
  }
  // A fraction bar groups each side, so neither needs brackets.
  return withStyle(apply("divide", [ungrouped(up), ungrouped(down)]), {
    division: "fraction",
  });
}

/** `node` without grouping brackets. */
function ungrouped(node: Node): Node {
  if (!node.style?.grouped) return node;
  const { grouped: _, ...style } = node.style;
  return { ...node, style } as Node;
}

/** `node` as a number times the rest: `−2x` is −2 and `x`. */
function coefficientOf(node: Node): [Q.Q, Node] {
  if (isRational(node)) return [Q.qOf(node), one()];
  if (node.kind === "apply" && node.operator === "negate") {
    const [c, rest] = coefficientOf(node.args[0]!);
    return [Q.neg(c), rest];
  }
  if (node.kind === "apply" && node.operator === "multiply") {
    const [first, ...others] = node.args;
    if (first && isRational(first)) return [Q.qOf(first), times(...others)];
  }
  return [Q.ONE, node];
}

/** `base` to the power `exponent`, or 1 or `base` itself where it's 0 or 1. */
function pow(base: Node, exponent: Node): Node {
  if (isNumber(exponent, 0n)) return one();
  if (isNumber(exponent, 1n)) return base;
  return apply("power", [asFactor(base), exponent]);
}

/** `exponent − 1`, worked out when it's a number. */
const lessOne = (exponent: Node): Node =>
  isRational(exponent)
    ? styledRational(Q.sub(Q.qOf(exponent), Q.ONE), [exponent])
    : apply("subtract", [exponent, one()]);

/** `fn(arg)`, written as `like` was: with or without parentheses. */
const callLike = (like: Call, fn: Node, arg: Node): Node => ({
  ...like,
  function: fn,
  args: [arg],
});

/** `fn(arg)²`, written `fn² arg` as in sec²x. */
const squared = (like: Call, fn: Node, arg: Node): Node =>
  apply("power", [callLike(like, fn, arg), integer(2)], {
    power: "onFunction",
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
    default:
      throw new TypeError(
        `Can't differentiate a ${node.kind}${node.kind === "limit" ? " yet" : ""}.`,
      );
  }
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
    case "subtract":
      return sum(d(a), negated(d(b)));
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
    default:
      throw new TypeError(`Can't differentiate ${operator}.`);
  }
}

/** A quotient rule's numerator, multiplied out with like terms combined. */
function tidyNumerator(top: Node): Node {
  return combineLikeTerms(simplifyArithmetic(expand(top)));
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
        (body, v) => tidy(derive(body, v, [])),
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
      for (let i = 0; i < fd.order; i++) body = tidy(derive(body, param, []));
      return tidy(substituteAll(body, [[param, n.args[0]!]]));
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

/** `before` itself where `after` is the same tree written the same way. */
const sameOr = (before: Node, after: Node) =>
  identical(before, after) ? before : after;

/** A result's arithmetic done and like terms combined. */
function tidy(node: Node): Node {
  return combineLikeTerms(simplifyArithmetic(node));
}

/**
 * The derivative of `node` with respect to `variable`, by the rules: the
 * sum, product, quotient, power and chain rules, and each known function's
 * derivative. `differentiate(sin(x²), "x")` is `2x cos(x²)`. Every other
 * symbol is a constant, unless it's `dependent` on the variable. An
 * equation is differentiated on both sides, as implicit differentiation
 * needs, and a vector or tuple entry by entry.
 *
 * The result has its arithmetic done and like terms combined, and a
 * quotient's numerator multiplied out, but it isn't factored or cancelled:
 * use `factor` and `cancel` for that. Derivatives written in `node` are
 * carried out first.
 *
 * Given no variable, it carries out the derivatives written in `node`:
 * `differentiate(d/dx x³)` is `3x²`, and a node with none comes back as
 * the same node. `dy/dx`, the derivative of a lone symbol, is left as it's
 * written.
 *
 * Throws a TypeError for what has no derivative by these rules, such as a
 * factorial or a limit, and for a definition that refers back to itself.
 */
export function differentiate(
  node: Node,
  variable: SymbolNode | string,
  options?: DifferentiateOptions,
): Node;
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
      containsDerivative(n) &&
      (n.kind === "derivative" ||
        (n.kind === "call" && n.function.kind === "functionDerivative"))
        ? sameOr(n, written(n, []))
        : n,
    );
  }
  const v = typeof given === "string" ? symbol(given) : given;
  const dependent = options.dependent ?? [];
  const ready = written(node, [symbolKey(v), ...dependent]);
  return tidy(derive(ready, v, dependent));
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
