import {
  equals,
  freeSymbols,
  symbol,
  type Context,
  type Node,
  type SymbolNode,
} from "@math-libraries/structs";
import type { Step } from "./builtins.js";
import { andThen, applyRule } from "./engine.js";
import type { Rule } from "./rule.js";
import { collect, expand } from "./operations.js";
import {
  coefficientsOf,
  equationOf,
  solveLinear,
  solveQuadraticFormula,
  solveSquareRoot,
  subtractRightSide,
  swapSides,
  type SolveProblem,
} from "./rules/solve.js";
import type { Computation } from "./trace.js";

export type { SolveProblem };

export interface SolveOptions {
  readonly context?: Context;
}

/** What `solveFor` returns: the steps to `variable = …`, and each value. */
export interface Solving extends Computation<Step> {
  /**
   * Each value of the variable, with no `±`: one for a linear equation, up
   * to two for a quadratic one. Empty when there's a problem.
   */
  readonly solutions: readonly Node[];
  /** Why the equation couldn't be solved. `result` is then the equation. */
  readonly problem?: SolveProblem;
}

const contains = (node: Node, variable: SymbolNode) =>
  freeSymbols(node).some((s) => equals(s, variable));

/**
 * Solves an equation for `variable` when it is linear or quadratic in it,
 * treating every other symbol as a number: `xy + y = 1 → y = 1/(x + 1)` and
 * `x² + y² = 4 → y = ±√(4 - x²)`. Steps: swap the sides or subtract the right
 * side, expand and collect by the variable, then isolate it, take a square
 * root, or use the quadratic formula. An equation already written
 * `variable = …` is solved with no steps.
 */
export function solveFor(
  equation: Node,
  variable: SymbolNode | string,
  options: SolveOptions = {},
): Solving {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  const failed = (problem: SolveProblem): Solving => ({
    result: equation,
    steps: [],
    solutions: [],
    problem,
  });
  const relation = equationOf(equation);
  if (!relation) return failed({ kind: "notEquation" });
  const [left, right] = relation.operands as [Node, Node];
  if (equals(left, v) && !contains(right, v)) {
    return { result: equation, steps: [], solutions: [right] };
  }
  const found = coefficientsOf(equation, v);
  if (!Array.isArray(found)) return failed(found as SolveProblem);

  const context = { ...options.context, settings: { variable: v } };
  const step = (node: Node, rule: Rule) =>
    applyRule(node, rule, { at: [], context }) as Computation<Step>;
  const matches = (node: Node, rule: Rule) =>
    rule.match(node, context) !== undefined;

  let done: Computation<Step> = { result: equation, steps: [] };
  if (matches(equation, swapSides)) done = step(equation, swapSides);
  const swapped = equationOf(done.result)!;
  if (equals(swapped.operands[0]!, v) && !contains(swapped.operands[1]!, v)) {
    return { ...done, solutions: [swapped.operands[1]!] };
  }
  if (matches(done.result, subtractRightSide)) {
    done = andThen(done, (n) => step(n, subtractRightSide));
  }
  const within = { at: ["operands", 0], context: options.context };
  done = andThen(done, (n) => expand(n, within));
  done = andThen(done, (n) => collect(n, v, within));
  const final = [solveLinear, solveSquareRoot, solveQuadraticFormula].find(
    (rule) => matches(done.result, rule),
  );
  // coefficientsOf found degree 1 or 2, and expanding keeps that.
  if (!final) throw new Error("No solving rule fits");
  done = andThen(done, (n) => step(n, final));
  const last = done.steps.at(-1)!.details as { values: readonly Node[] };
  return { ...done, solutions: last.values };
}
