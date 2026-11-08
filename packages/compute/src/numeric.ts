import {
  logBase,
  toDebugString,
  type Node,
  type Rational,
  type SymbolNode,
} from "@math-libraries/structs";

// Numeric evaluation: the real number an expression stands for, in floating
// point, with the values of its symbols given by a scope.

/**
 * What symbols stand for when evaluating, by name. A value is a number, or a
 * node evaluated in the same scope: an expression for a symbol (`a` is
 * `2b`), or a lambda for a function (`f` is `x ↦ x²`). A symbol with a
 * subscript is named with an underscore and its subscript's debug string,
 * so `x₁` is `"x_1"`.
 */
export type Scope = Readonly<Record<string, number | Node>>;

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
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
};

/** The name a symbol has in a scope. */
export function scopeName(symbol: SymbolNode): string {
  return symbol.subscript
    ? `${symbol.name}_${toDebugString(symbol.subscript)}`
    : symbol.name;
}

/** n! for whole n, NaN otherwise. */
export function realFactorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) return NaN;
  if (n > 170) return Infinity;
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

/** The real `index`th root of `radicand`: odd roots of negatives are negative. */
export function realRoot(radicand: number, index: number): number {
  if (radicand < 0 && Number.isInteger(index) && Math.abs(index) % 2 === 1) {
    return -((-radicand) ** (1 / index));
  }
  return radicand ** (1 / index);
}

const isOddDenominator = (node: Node): node is Rational =>
  node.kind === "rational" && BigInt(node.denominator) % 2n === 1n;

/**
 * The real value of an expression, with symbols and functions valued by
 * `scope`. NaN where there is no single real value: a symbol or function the
 * scope doesn't give, division by zero, a logarithm of a negative, `i`, `±`,
 * a definition that refers back to itself, or anything that isn't a number,
 * such as an equation or a set (see `unknownSymbols` to tell those apart).
 * Angles are in radians. A negative base to an exact power with an odd
 * denominator is real, as on paper: `(-8)^(1/3)` is -2, and `x^(2/3)` is
 * defined for every real x.
 */
export function evaluate(node: Node, scope: Scope = {}): number {
  return evaluateIn(node, scope, noLocals, new Set());
}

const noLocals: Readonly<Record<string, number>> = {};

/**
 * Evaluates in `scope`, with `locals` holding the values of the parameters
 * of the lambda being called, and `pending` the names whose definitions are
 * being evaluated, so a definition that refers to itself is NaN rather than
 * endless. Definitions are evaluated with no locals: a parameter `x` means
 * nothing inside the definition of another symbol.
 */
function evaluateIn(
  node: Node,
  scope: Scope,
  locals: Readonly<Record<string, number>>,
  pending: ReadonlySet<string>,
): number {
  const ev = (n: Node) => evaluateIn(n, scope, locals, pending);
  switch (node.kind) {
    case "rational":
      return Number(node.numerator) / Number(node.denominator);
    case "approximate":
      return Number(node.value);
    case "symbol": {
      const name = scopeName(node);
      const local = locals[name];
      if (local !== undefined) return local;
      const value = scope[name];
      if (typeof value === "number") return value;
      if (value === undefined || pending.has(name)) return NaN;
      return evaluateIn(value, scope, noLocals, new Set(pending).add(name));
    }
    case "constant":
      return node.name === "pi"
        ? Math.PI
        : node.name === "e"
          ? Math.E
          : node.name === "infinity"
            ? Infinity
            : NaN;
    case "apply": {
      const { args } = node;
      switch (node.operator) {
        case "add":
          return args.reduce((sum, arg) => sum + ev(arg), 0);
        case "subtract":
          return ev(args[0]!) - ev(args[1]!);
        case "multiply":
          return args.reduce((product, arg) => product * ev(arg), 1);
        case "divide":
          return ev(args[0]!) / ev(args[1]!);
        case "negate":
          return -ev(args[0]!);
        case "power": {
          const [base, exponent] = [ev(args[0]!), args[1]!];
          if (base < 0 && isOddDenominator(exponent)) {
            const magnitude = (-base) ** ev(exponent);
            return BigInt(exponent.numerator) % 2n === 0n
              ? magnitude
              : -magnitude;
          }
          return base ** ev(exponent);
        }
        case "root":
          return realRoot(ev(args[0]!), ev(args[1]!));
        case "abs":
          return Math.abs(ev(args[0]!));
        case "factorial":
          return realFactorial(ev(args[0]!));
        default:
          return NaN;
      }
    }
    case "call": {
      const fn = node.function;
      if (fn.kind === "constant") {
        const base = logBase(node);
        if (base !== undefined) {
          return Math.log(ev(node.args[0]!)) / Math.log(ev(base));
        }
        const real = realFunctions[fn.name];
        return real && node.args.length === 1 ? real(ev(node.args[0]!)) : NaN;
      }
      let lambda: Node | undefined = fn;
      let inner = pending;
      if (fn.kind === "symbol") {
        const name = scopeName(fn);
        const value = scope[name];
        if (pending.has(name) || typeof value === "number") return NaN;
        lambda = value;
        inner = new Set(pending).add(name);
      }
      if (lambda?.kind !== "lambda") return NaN;
      if (lambda.params.length !== node.args.length) return NaN;
      const params: Record<string, number> = {};
      lambda.params.forEach((param, i) => {
        params[scopeName(param)] = ev(node.args[i]!);
      });
      return evaluateIn(lambda.body, scope, params, inner);
    }
    default:
      return NaN;
  }
}

/** Why `evaluate` can't give an expression a value from its scope. */
export type EvaluationProblem =
  /** A symbol, or a function called by name, that the scope doesn't give. */
  | { readonly kind: "unknown"; readonly symbol: SymbolNode }
  /** A definition in the scope that refers back to itself. */
  | { readonly kind: "circular"; readonly symbol: SymbolNode }
  /** A function called with the wrong number of arguments. */
  | {
      readonly kind: "arity";
      readonly symbol: SymbolNode;
      readonly expected: number;
      readonly given: number;
    }
  /** A node that isn't a real number, such as an equation, a set or `i`. */
  | { readonly kind: "notANumber"; readonly node: Node };

/**
 * What keeps `evaluate` from giving `node` a value in `scope`, following
 * the definitions it uses, in order of first appearance: empty when every
 * symbol has a value. Check an expression once with this, then evaluate it
 * at as many points as needed; a NaN from `evaluate` with no problems here
 * means the expression has no real value at that point.
 */
export function evaluationProblems(
  node: Node,
  scope: Scope = {},
): EvaluationProblem[] {
  const problems: EvaluationProblem[] = [];
  const seen = new Set<string>();
  const report = (key: string, problem: EvaluationProblem) => {
    if (seen.has(key)) return;
    seen.add(key);
    problems.push(problem);
  };
  /** Checks a definition's value, unless it's already pending. */
  const define = (
    symbol: SymbolNode,
    value: Node,
    bound: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ) => {
    const name = scopeName(symbol);
    if (pending.has(name)) {
      report(`circular ${name}`, { kind: "circular", symbol });
      return;
    }
    walk(value, bound, new Set(pending).add(name));
  };
  const walk = (
    n: Node,
    bound: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ): void => {
    const each = (nodes: readonly Node[]) =>
      nodes.forEach((child) => walk(child, bound, pending));
    switch (n.kind) {
      case "rational":
      case "approximate":
        return;
      case "symbol": {
        const name = scopeName(n);
        if (bound.has(name)) return;
        const value = scope[name];
        if (value === undefined) {
          report(`unknown ${name}`, { kind: "unknown", symbol: n });
        } else if (typeof value !== "number") {
          define(n, value, new Set(), pending);
        }
        return;
      }
      case "constant":
        if (!["pi", "e", "infinity"].includes(n.name)) {
          report(`nan ${n.name}`, { kind: "notANumber", node: n });
        }
        return;
      case "apply":
        if (n.operator === "plusMinus" || !numericOperators.has(n.operator)) {
          report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
        }
        each(n.args);
        return;
      case "call": {
        each(n.args);
        const fn = n.function;
        if (fn.kind === "constant") {
          if (!realFunctions[fn.name]) {
            report(`nan ${fn.name}`, { kind: "notANumber", node: fn });
          }
          return;
        }
        if (fn.kind !== "symbol") {
          walk(fn, bound, pending);
          return;
        }
        const name = scopeName(fn);
        const value = scope[name];
        if (value === undefined || typeof value === "number") {
          report(`unknown ${name}`, { kind: "unknown", symbol: fn });
          return;
        }
        if (value.kind === "lambda" && value.params.length !== n.args.length) {
          report(`arity ${name}`, {
            kind: "arity",
            symbol: fn,
            expected: value.params.length,
            given: n.args.length,
          });
          return;
        }
        if (pending.has(name)) {
          report(`circular ${name}`, { kind: "circular", symbol: fn });
          return;
        }
        if (value.kind !== "lambda") {
          report(`unknown ${name}`, { kind: "unknown", symbol: fn });
          return;
        }
        const params = new Set(value.params.map(scopeName));
        walk(value.body, params, new Set(pending).add(name));
        return;
      }
      default:
        report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
    }
  };
  walk(node, new Set(), new Set());
  return problems;
}

const numericOperators = new Set([
  "add",
  "subtract",
  "multiply",
  "divide",
  "negate",
  "power",
  "root",
  "abs",
  "factorial",
]);
