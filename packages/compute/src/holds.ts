import {
  children,
  freeSymbols,
  isCondition,
  type Node,
  type Relation,
  type RelationOperator,
} from "@bamboo-math/structs";
import { exactNumber } from "./exact.js";
import * as E from "./exactNumber.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { inline } from "./inline.js";
import { settled } from "./pieces.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";

// Testing relations: whether an equation or inequality is true once its
// symbols have values.

/**
 * Lists the separate equations and inequalities in a condition. For example,
 * `x < −1 or x > 1` gives `x < −1` and `x > 1`.
 *
 * You'd use it to analyze a condition yourself, such as to find its boundary: a
 * condition can only switch between true and false at a point where one of
 * these does. To test whether a condition is true, use {@link holds}.
 *
 * It looks inside `and`, `or`, `not` and systems of equations, and lists what
 * it finds in the order it's written. A `not` is dropped, so `not (x < 1)`
 * gives `x < 1`. A chain such as `1 < x ≤ 3` stays in one piece.
 *
 * @param condition - The condition, as a struct (an object that describes what
 *   math means).
 * @returns The equations and inequalities, or an empty list if `condition`
 *   isn't a condition.
 *
 * @example
 * ```ts
 * import { relationsOf } from "@bamboo-math/compute";
 * import { gt, lt, or } from "@bamboo-math/structs";
 *
 * // x < −1 or x > 1
 * relationsOf(or(lt("x", -1), gt("x", 1))); // → [x < −1, x > 1]
 * ```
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

/** Whether `node` is `∞` or `−∞`. */
function isInfinity(node: Node): boolean {
  if (node.kind === "apply" && node.operator === "negate") {
    return isInfinity(node.args[0]!);
  }
  return node.kind === "constant" && node.name === "infinity";
}

/**
 * The order of each pair of neighbouring operands, exactly when every
 * operand has an exact value, or else in floating point. Nothing when an
 * operand has no real value.
 */
function orders(
  operands: readonly Node[],
  scope: Scope,
  locals?: ReadonlyMap<string, E.ExactNumber>,
  pending?: ReadonlySet<string>,
): Order[] | undefined {
  const exact = operands.map((operand) =>
    exactNumber(operand, scope, locals, pending),
  );
  // ∞ isn't a number, but `x < ∞` can be told.
  const hasNoValue = exact.some(
    (value, i) =>
      "reason" in value &&
      value.reason === "noValue" &&
      !isInfinity(operands[i]!),
  );
  if (hasNoValue) return undefined;
  if (exact.every((value): value is E.ExactNumber => !("reason" in value))) {
    const signs = exact.slice(1).map((b, i) => E.signOf(E.sub(exact[i]!, b)));
    // A difference too near 0 to tell the sign of is compared in floats.
    if (!signs.includes(undefined)) return signs as Order[];
  }
  const values: Record<string, number | Node> = { ...scope };
  for (const [name, value] of locals ?? []) values[name] = E.toNumber(value);
  const floats = operands.map((operand) => evaluateFloat(operand, values));
  if (floats.some(Number.isNaN)) return undefined;
  // An infinite side is too large for a float, or else has no value.
  const hasPole = operands.some(
    (operand, i) =>
      !Number.isFinite(floats[i]) &&
      !isInfinity(operand) &&
      !domainTest(operand, values, [])(),
  );
  if (hasPole) return undefined;
  return floats.slice(1).map((b, i) => compareFloats(floats[i]!, b));
}

/**
 * Tests whether an equation or inequality is true for the values you give. For
 * example, `x² < 5` is true when `x` is `2`, and false when `x` is `3`.
 *
 * It also understands chains such as `1 < x ≤ 3`, systems of equations, and
 * conditions joined with `and`, `or` and `not`. To test the same condition at
 * many points, {@link compileHolds} is faster.
 *
 * It returns `undefined`, not `false`, when it can't tell. That happens when
 * `scope` is missing a letter, when a side has no real value (as `1/x` has none
 * at `0`), and when `node` isn't an equation, inequality or other condition. To
 * find out what's wrong, call {@link evaluationProblems} on each side. An `or`
 * with one true part is true even if another part can't be tested.
 *
 * **How equality is decided.** The sides are compared exactly if they have
 * exact values, as {@link evaluateExact} finds them. So `0.1 + 0.2 = 0.3` and
 * `(√2)² = 2` are true, without the rounding errors you'd get in JavaScript.
 * Other values, such as `e` or `∛2`, are compared as ordinary numbers, and
 * count as equal if they agree to about 12 significant digits. So do any two
 * values within about `10⁻¹²` of each other, which matters for very small ones.
 *
 * `∞` is larger than every number, so `x < ∞` is true.
 *
 * @param node - The equation, inequality or other condition, as a struct (an
 *   object that describes what math means).
 * @param scope - The values of the letters in it, such as `{ x: 2 }`.
 * @returns `true` or `false`, or `undefined` if it can't tell.
 *
 * @example
 * ```ts
 * import { holds } from "@bamboo-math/compute";
 * import { lt, power } from "@bamboo-math/structs";
 *
 * // x² < 5
 * holds(lt(power("x", 2), 5), { x: 2 }); // → true
 * holds(lt(power("x", 2), 5), { x: 3 }); // → false
 * holds(lt(power("x", 2), 5)); // → undefined, since x has no value
 * ```
 */
export function holds(node: Node, scope: Scope = {}): boolean | undefined {
  return holdsWith(node, scope);
}

/**
 * {@link holds} inside a lambda, a sum or a definition, with what
 * `exactNumber` knows there: the values of the names bound around `node`, and
 * the definitions being worked out.
 */
export function holdsWith(
  node: Node,
  scope: Scope,
  locals?: ReadonlyMap<string, E.ExactNumber>,
  pending?: ReadonlySet<string>,
): boolean | undefined {
  const each = (part: Node) => holdsWith(part, scope, locals, pending);
  const logic = logicOf(node);
  if (logic) return logic.combine(logic.args.map(each));
  if (node.kind === "system") {
    let result = true;
    for (const relation of node.relations) {
      const holding = each(relation);
      if (holding === undefined) return undefined;
      result &&= holding;
    }
    return result;
  }
  if (node.kind !== "relation") return undefined;
  const found = orders(node.operands, scope, locals, pending);
  if (!found) return undefined;
  return node.operators.every((operator, i) => satisfies[operator](found[i]!));
}

/**
 * Turns an equation or inequality into a fast JavaScript function that tests
 * whether it's true. Compile `y > x²` once, and you can then test any point
 * `(x, y)`.
 *
 * Use it when you're testing many points, such as to see whether a click landed
 * inside a shaded region. For a single test, {@link holds} is simpler, and it's
 * also more exact: this always compares ordinary JavaScript numbers, and counts
 * them as equal if they agree to about 12 significant digits. To draw the
 * region itself, see {@link compileRegion}.
 *
 * The function returns `undefined` when it can't tell, such as where a side has
 * no real value or a letter has no value.
 *
 * Some values are real but too large for a JavaScript number, as `|x|^(1/x)` is
 * when `x` is just below `0`. Those are treated as `∞`, so `y < |x|^(1/x)` is
 * true there for every `y`. That's different from `1/x` at `0`, which has no
 * value and gives `undefined`.
 *
 * @param node - The condition to test, as a struct (an object that describes
 *   what math means). It can use everything `holds` understands.
 * @param scope - The values of any other letters, such as `{ a: 2 }`. Pass `{}`
 *   if there are none.
 * @param variables - The names of the variables, such as `["x", "y"]`, in the
 *   order the function should take them.
 * @returns A function that takes each variable's value and returns `true`,
 *   `false` or `undefined`.
 *
 * @example
 * ```ts
 * import { compileHolds } from "@bamboo-math/compute";
 * import { gt, power } from "@bamboo-math/structs";
 *
 * // y > x²
 * const isAbove = compileHolds(gt("y", power("x", 2)), {}, ["x", "y"]);
 * isAbove(1, 2); // → true
 * isAbove(2, 1); // → false
 * ```
 */
export function compileHolds(
  node: Node,
  scope: Scope,
  variables: readonly string[],
): (...values: number[]) => boolean | undefined {
  return compileTruth(node, (side) => ({
    value: compileFloat(side, scope, variables),
    inDomain: () => domainTest(side, scope, variables),
  }));
}

/** One side of a relation, compiled to functions of `Args`. */
export interface CompiledSide<Args extends readonly unknown[]> {
  readonly value: (...args: Args) => number;
  /**
   * Compiles a test of whether the side's restrictions hold, called the first
   * time the side isn't finite.
   */
  readonly inDomain: () => (...args: Args) => boolean;
}

/**
 * {@link compileHolds} with each side compiled by `compileSide`, for
 * functions that take something other than the variables' values.
 */
export function compileTruth<Args extends readonly unknown[]>(
  node: Node,
  compileSide: (side: Node) => CompiledSide<Args>,
): (...args: Args) => boolean | undefined {
  const logic = logicOf(node);
  if (logic) {
    const tests = logic.args.map((arg) => compileTruth(arg, compileSide));
    return (...args) => logic.combine(tests.map((test) => test(...args)));
  }
  if (node.kind === "system") {
    const tests = node.relations.map((relation) =>
      compileTruth(relation, compileSide),
    );
    return (...args) => {
      let result = true;
      for (const test of tests) {
        const each = test(...args);
        if (each === undefined) return undefined;
        result &&= each;
      }
      return result;
    };
  }
  if (node.kind !== "relation") return () => undefined;
  const sides = node.operands.map(compileSide);
  const checks = node.operators.map((operator) => satisfies[operator]);
  // Each side's restrictions, compiled the first time a side isn't finite.
  const domains: ((...args: Args) => boolean)[] = [];
  const inDomain = (i: number, args: Args) => {
    domains[i] ??= sides[i]!.inDomain();
    return domains[i](...args);
  };
  return (...args) => {
    const found = sides.map((side) => side.value(...args));
    for (const [i, value] of found.entries()) {
      if (Number.isNaN(value)) return undefined;
      if (!Number.isFinite(value) && !inDomain(i, args)) return undefined;
    }
    return checks.every((check, i) =>
      check(compareFloats(found[i]!, found[i + 1]!)),
    );
  };
}

/** Whether there's a piecewise function anywhere in `node`. */
function hasCases(node: Node): boolean {
  return (
    node.kind === "piecewise" ||
    children(node).some(([child]) => hasCases(child))
  );
}

/**
 * Whether `node` has a value at a point by its restrictions in each of
 * `variables` and each number in `scope`, compiled: false where one fails or
 * can't be told.
 */
export function domainTest(
  node: Node,
  scope: Scope,
  variables: readonly string[],
): (...values: number[]) => boolean {
  // With none of the variables in it, `1/0` has no restrictions to test.
  if (!isInfinity(node) && !freeSymbols(node).length) {
    const value = exactNumber(node, scope);
    if ("reason" in value && value.reason === "noValue") return () => false;
  }
  const written = inline(node, scope, variables);
  if (written && hasCases(written)) {
    return (...values) => {
      const here: Record<string, number | Node> = { ...scope };
      variables.forEach((name, i) => (here[name] = values[i] ?? NaN));
      const piece = settled(written, here);
      if (typeof piece === "string") return false;
      return domainTest(piece, scope, variables)(...values);
    };
  }
  const given = Object.keys(scope).filter((n) => typeof scope[n] === "number");
  const tests = [...new Set([...variables, ...given])]
    .flatMap((v) => restrictions(node, scope, v))
    .map((r) => compileHolds(r, scope, variables));
  return (...values) => tests.every((test) => test(...values) === true);
}
