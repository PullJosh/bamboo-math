import { children, type Node, type SymbolNode } from "@math-libraries/structs";
import { keyOf } from "./polynomial.js";

// A numeric evaluator for checking traces in tests: every step's before and
// after should agree at any point. Private to the package.

/** A stable pseudo-random value in [0, 1) for a string. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

const functions: Record<string, (x: number) => number> = {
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

/**
 * The value of an expression, with symbols valued by `valueOf`. Unknown
 * functions such as `f(x)` get a fixed made-up function, so `f(x)` means the
 * same on both sides of a step. NaN where there is no real value.
 */
export function evaluate(
  node: Node,
  valueOf: (symbol: SymbolNode) => number,
): number {
  const ev = (n: Node) => evaluate(n, valueOf);
  switch (node.kind) {
    case "rational":
      return Number(node.numerator) / Number(node.denominator);
    case "approximate":
      return Number(node.value);
    case "symbol":
      return valueOf(node);
    case "constant":
      return node.name === "pi" ? Math.PI : node.name === "e" ? Math.E : NaN;
    case "apply": {
      const args = node.args.map(ev);
      const [a = NaN, b = NaN] = args;
      switch (node.operator) {
        case "add":
          return args.reduce((s, x) => s + x, 0);
        case "subtract":
          return a - b;
        case "multiply":
          return args.reduce((p, x) => p * x, 1);
        case "divide":
          return a / b;
        case "negate":
          return -a;
        case "power":
          return a ** b;
        case "root":
          return a < 0 && b % 2 === 1 ? -((-a) ** (1 / b)) : a ** (1 / b);
        case "abs":
          return Math.abs(a);
        case "factorial":
          return factorial(a);
        default:
          return NaN;
      }
    }
    case "call": {
      const args = node.args.map(ev);
      const fn = node.function;
      if (fn.kind === "constant" && functions[fn.name] && args.length === 1) {
        return functions[fn.name]!(args[0]!);
      }
      // A logarithm's base is its second argument.
      if (fn.kind === "constant" && fn.name === "log" && args.length === 2) {
        return Math.log(args[0]!) / Math.log(args[1]!);
      }
      const seed = hash(keyOf(fn));
      return Math.sin(
        args.reduce((s, x, i) => s + x * (1.3 + i + seed), seed * 10),
      );
    }
    default:
      return NaN;
  }
}

const containers = new Set([
  "relation",
  "system",
  "finiteSet",
  "interval",
  "vector",
  "matrix",
  "tuple",
]);

/** The values of every expression in a tree, reading through containers such as equations. */
export function values(
  node: Node,
  valueOf: (symbol: SymbolNode) => number,
): number[] {
  if (containers.has(node.kind)) {
    return children(node).flatMap(([child]) => values(child, valueOf));
  }
  return [evaluate(node, valueOf)];
}
