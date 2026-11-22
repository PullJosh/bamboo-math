import {
  freeSymbols,
  toDebugString,
  type Node,
  type SymbolNode,
  symbolKey,
} from "@math-libraries/structs";
import { carriedOut } from "./differentiate.js";
import { findLimit } from "./limit.js";
import { exactNumber } from "./exact.js";
import { realFunctions } from "./float.js";
import type { Scope } from "./scope.js";

/**
 * Why `compileFloat`, `evaluateFloat` or `evaluateExact` can't give an
 * expression a value from its scope.
 */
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
  | { readonly kind: "notANumber"; readonly node: Node }
  /**
   * Only with `exact`: the first node with no exact value, because it's
   * known only approximately, as ∛2, e or sin 1 are (`inexact`), has no real value (`noValue`), or is too large
   * to work out (`tooLarge`). `evaluateExact` gives an approximate value for
   * the first and last, and nothing for `noValue`.
   */
  | {
      readonly kind: "inexact" | "noValue" | "tooLarge";
      readonly node: Node;
    };

export interface EvaluationProblemsOptions {
  /**
   * Symbols a compiled function will be given values for, such as `["x"]`
   * for `compileFloat(node, scope, "x")`. They hide any value in the scope.
   */
  readonly variables?: readonly string[];
  /**
   * Check for an exact value, as `evaluateExact` would find it, after the
   * other problems: one more problem says where and why there is none.
   * Can't be used with `variables`.
   */
  readonly exact?: boolean;
}

/**
 * What keeps `node` from having a value in `scope`, following the
 * definitions it uses, in order of first appearance: empty when every
 * symbol has a value. Check an expression once with this, then evaluate it
 * at as many points as needed; a NaN from `compileFloat`'s function with no
 * problems here means the expression has no real value at that point.
 */
export function evaluationProblems(
  node: Node,
  scope: Scope = {},
  options: EvaluationProblemsOptions = {},
): EvaluationProblem[] {
  const { variables = [], exact = false } = options;
  if (exact && variables.length > 0) {
    throw new TypeError("evaluationProblems can't check variables exactly.");
  }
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
    const name = symbolKey(symbol);
    if (pending.has(name)) {
      report(`circular ${name}`, { kind: "circular", symbol });
      return;
    }
    walk(value, bound, new Set(pending).add(name));
  };
  /** A derivative's problems are those of what it is once carried out. */
  const derivativeOf = (
    n: Node,
    bound: ReadonlySet<string>,
    pending: ReadonlySet<string>,
  ) => {
    const out = carriedOut(n, scope, [...bound, ...variables]);
    if (out) walk(out, bound, pending);
    else report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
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
        const name = symbolKey(n);
        if (bound.has(name) || variables.includes(name)) return;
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
      case "derivative":
        derivativeOf(n, bound, pending);
        return;
      case "limit": {
        const before = problems.length;
        walk(n.point, bound, pending);
        walk(n.body, new Set(bound).add(symbolKey(n.variable)), pending);
        // With everything it needs, a limit that doesn't exist has no value.
        const free = freeSymbols(n).map(symbolKey);
        const given = !free.some((s) => bound.has(s) || variables.includes(s));
        if (problems.length === before && given) {
          if (findLimit(n, { scope }).problem) {
            report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
          }
        }
        return;
      }
      case "call": {
        if (n.function.kind === "functionDerivative") {
          derivativeOf(n, bound, pending);
          return;
        }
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
        const name = symbolKey(fn);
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
        const params = new Set(value.params.map(symbolKey));
        walk(value.body, params, new Set(pending).add(name));
        return;
      }
      default:
        report(`nan ${toDebugString(n)}`, { kind: "notANumber", node: n });
    }
  };
  walk(node, new Set(), new Set());
  if (exact && problems.length === 0) {
    const value = exactNumber(node, scope);
    if ("reason" in value)
      problems.push({ kind: value.reason, node: value.node });
  }
  return problems;
}

const numericOperators = new Set([
  "add",
  "multiply",
  "divide",
  "negate",
  "power",
  "root",
  "abs",
  "sign",
  "factorial",
]);
