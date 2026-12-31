import {
  children,
  logBase,
  type Node,
  type SymbolNode,
  keyOf,
} from "@bamboo-math/structs";
import { realFactorial, realFunctions } from "./float.js";
import { powerExponent, realPower, realRoot } from "./realPower.js";

// A numeric evaluator for checking results in tests: an operation's input and
// result should agree at any point. Private to the package.

/** A stable pseudo-random value in [0, 1) for a string. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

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
        case "multiply":
          return args.reduce((p, x) => p * x, 1);
        case "divide":
          return a / b;
        case "negate":
          return -a;
        case "power":
          return realPower(a, powerExponent(node.args[1]!, {}, b));
        case "root":
          return realRoot(a, b);
        case "abs":
          return Math.abs(a);
        case "sign":
          return Math.sign(a);
        case "factorial":
          return realFactorial(a);
        default:
          return NaN;
      }
    }
    case "call": {
      const args = node.args.map(ev);
      const fn = node.function;
      if (
        fn.kind === "constant" &&
        realFunctions[fn.name] &&
        args.length === 1
      ) {
        return realFunctions[fn.name]!(args[0]!);
      }
      if (logBase(node) !== undefined) {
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
