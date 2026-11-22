import {
  isCondition,
  type Node,
  type Relation,
  type RelationOperator,
} from "@math-libraries/structs";
import { exactNumber } from "./exact.js";
import * as E from "./exactNumber.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";

// Testing relations: whether an equation or inequality is true once its
// symbols have values.

/**
 * Every relation `condition` is made of, through systems and `and`, `or` and
 * `not`, in order. A condition can only change where one of them does, so
 * `x < −1 ∨ x > 1` can only change at −1 and 1. Nothing for a node that
 * isn't a condition.
 */
export function relationsOf(condition: Node): Relation[] {
  if (condition.kind === "relation") return [condition];
  if (condition.kind === "system") return [...condition.relations];
  if (condition.kind !== "apply") return [];
  return condition.args.flatMap(relationsOf);
}

/**
 * How close two floats must be to count as equal, relative to the larger
 * of them (or to 1, for values near zero). Rounding makes `(√2)² = 2`
 * come out as 2.0000000000000004 in floating point.
 */
const tolerance = 1e-12;

/** -1, 0 or 1 as `a` is less than, equal to or greater than `b`. */
type Order = -1 | 0 | 1;

function compareFloats(a: number, b: number): Order {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return a < b ? -1 : a > b ? 1 : 0;
  }
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  if (Math.abs(a - b) <= tolerance * scale) return 0;
  return a < b ? -1 : 1;
}

const satisfies: Record<RelationOperator, (order: Order) => boolean> = {
  eq: (order) => order === 0,
  ne: (order) => order !== 0,
  lt: (order) => order < 0,
  le: (order) => order <= 0,
  gt: (order) => order > 0,
  ge: (order) => order >= 0,
};

type Truth = boolean | undefined;

/**
 * `and`, `or` or `not` of conditions, with how to combine what each
 * argument gives, or nothing for any other node. An argument that can't be
 * told only matters when the others don't settle it: `x > 0 ∨ 1/y > 0` holds
 * at x = 1 whatever y is.
 */
function logicOf(
  node: Node,
): { args: readonly Node[]; combine: (each: Truth[]) => Truth } | undefined {
  if (!isCondition(node) || node.kind !== "apply") return undefined;
  const { args } = node;
  switch (node.operator) {
    case "and":
      return {
        args,
        combine: (each) =>
          each.includes(false) ? false : each.every(Boolean) || undefined,
      };
    case "or":
      return {
        args,
        combine: (each) =>
          each.includes(true)
            ? true
            : each.includes(undefined)
              ? undefined
              : false,
      };
    case "not":
      return {
        args,
        combine: ([one]) => (one === undefined ? undefined : !one),
      };
  }
}

/**
 * The order of each pair of neighbouring operands, exactly when every
 * operand has an exact value, or else in floating point. Nothing when an
 * operand has no real value.
 */
function orders(operands: readonly Node[], scope: Scope): Order[] | undefined {
  const exact = operands.map((operand) => exactNumber(operand, scope));
  if (exact.some((value) => "reason" in value && value.reason === "noValue")) {
    return undefined;
  }
  if (exact.every((value): value is E.ExactNumber => !("reason" in value))) {
    const signs = exact.slice(1).map((b, i) => E.signOf(E.sub(exact[i]!, b)));
    // A difference too near 0 to tell the sign of is compared in floats.
    if (!signs.includes(undefined)) return signs as Order[];
  }
  const floats = operands.map((operand) => evaluateFloat(operand, scope));
  if (floats.some(Number.isNaN)) return undefined;
  return floats.slice(1).map((b, i) => compareFloats(floats[i]!, b));
}

/**
 * Whether an equation or inequality is true, with symbols valued by
 * `scope`: `holds(x² < 5, { x: 2 })` is true. A chain such as `1 < x ≤ 3`
 * holds when every link does, and a system when every relation in it does.
 * `and`, `or` and `not` of conditions hold as they say, so `x < −1 ∨ x > 1`
 * holds at x = 2.
 *
 * The sides are compared exactly when they have exact values, rational
 * multiples of π and square roots included, so `0.1 + 0.2 = 0.3`,
 * `(√2)² = 2` and `π/2 = ½π` hold, and `(√2)² = 2.0000001` doesn't.
 * Otherwise they're compared in floating point, where values within about
 * 12 significant digits of each other count as equal: `e·e = e²` holds, and
 * so does `∛2 · 10⁻¹³ = 0`.
 *
 * Nothing comes back when it can't be told: when a side has no real value
 * (`1/x > 0` at x = 0, a symbol the scope doesn't give, or ∞), or when
 * `node` isn't a condition. `evaluationProblems` on each side says
 * why.
 */
export function holds(node: Node, scope: Scope = {}): boolean | undefined {
  const logic = logicOf(node);
  if (logic) {
    return logic.combine(logic.args.map((arg) => holds(arg, scope)));
  }
  if (node.kind === "system") {
    let result = true;
    for (const relation of node.relations) {
      const each = holds(relation, scope);
      if (each === undefined) return undefined;
      result &&= each;
    }
    return result;
  }
  if (node.kind !== "relation") return undefined;
  const found = orders(node.operands, scope);
  if (!found) return undefined;
  return node.operators.every((operator, i) => satisfies[operator](found[i]!));
}

/**
 * Compiles a relation into a fast test of `variables`, for testing at many
 * points as a graph does: `compileHolds(y > x², {}, ["x", "y"])(1, 2)` is
 * true. It gives what `holds` does, except that the sides are always
 * compared in floating point, with the same tolerance.
 *
 * A side that isn't finite there has no value (1/0, at the edge of its
 * domain) unless its restrictions all hold there: then it's a real number
 * too large for a float, as |x|^(1/x) is for x just below 0, and it's
 * beyond every other, so `y < |x|^(1/x)` holds there for every y.
 */
export function compileHolds(
  node: Node,
  scope: Scope,
  variables: readonly string[],
): (...values: number[]) => boolean | undefined {
  const logic = logicOf(node);
  if (logic) {
    const tests = logic.args.map((arg) => compileHolds(arg, scope, variables));
    return (...values) => logic.combine(tests.map((test) => test(...values)));
  }
  if (node.kind === "system") {
    const tests = node.relations.map((relation) =>
      compileHolds(relation, scope, variables),
    );
    return (...values) => {
      let result = true;
      for (const test of tests) {
        const each = test(...values);
        if (each === undefined) return undefined;
        result &&= each;
      }
      return result;
    };
  }
  if (node.kind !== "relation") return () => undefined;
  const sides = node.operands.map((operand) =>
    compileFloat(operand, scope, variables),
  );
  const checks = node.operators.map((operator) => satisfies[operator]);
  // Each side's restrictions, compiled the first time a side isn't finite.
  const domains: ((...values: number[]) => boolean)[] = [];
  const inDomain = (i: number, values: number[]) => {
    domains[i] ??= domainTest(node.operands[i]!, scope, variables);
    return domains[i](...values);
  };
  return (...values) => {
    const found = sides.map((side) => side(...values));
    for (const [i, value] of found.entries()) {
      if (Number.isNaN(value)) return undefined;
      if (!Number.isFinite(value) && !inDomain(i, values)) return undefined;
    }
    return checks.every((check, i) =>
      check(compareFloats(found[i]!, found[i + 1]!)),
    );
  };
}

/**
 * Whether `node` has a value at a point by its restrictions in each of
 * `variables`, compiled: false where one fails or can't be told.
 */
function domainTest(
  node: Node,
  scope: Scope,
  variables: readonly string[],
): (...values: number[]) => boolean {
  const tests = variables
    .flatMap((v) => restrictions(node, scope, v))
    .map((r) => compileHolds(r, scope, variables));
  return (...values) => tests.every((test) => test(...values) === true);
}
