import {
  and,
  chain,
  divide,
  eq,
  freeSymbols,
  keyOf,
  negate,
  subtract,
  symbol,
  type Condition,
  type Node,
  type Relation,
  type RelationOperator,
  type SymbolNode,
} from "@bamboo-math/structs";
import { simplifyArithmetic } from "./arithmetic.js";
import * as E from "./exactNumber.js";
import { exactlyKnown, exactlyWritten } from "./exact.js";
import { evaluateFloat } from "./float.js";
import { holds } from "./holds.js";
import { polynomialNode } from "./output.js";
import { monomial, polynomialOf, type Monomial } from "./polynomial.js";

// Results that hold only under conditions: `x²/x` cancels to `x` where
// `x ≠ 0`, and `xy = 1` solves to `y = 1/x` where `x ≠ 0`. The conditions
// sit beside the node, not in it, since structs record what was written.

/**
 * A `Conditional` holds a simplified expression, along with the conditions
 * under which it's equal to the original. You get one from {@link cancelWhere}.
 * For example, `x²/x` simplifies to `x`, but only where `x ≠ 0`.
 */
export interface Conditional {
  /** The simplified expression. */
  readonly node: Node;
  /**
   * The conditions, such as `x ≠ 0`. When all of them are true, `node` equals
   * the original expression, as long as the original has a value. Simple
   * conditions are solved for their variable, so you get `x ≠ −1` instead of
   * `x + 1 ≠ 0`.
   *
   * The list is empty when nothing needs to be ruled out.
   */
  readonly where: readonly Condition[];
}

/**
 * Joins a simplified expression and its conditions into a single statement,
 * such as `y = x and x ≠ 0`.
 *
 * It's for the result of {@link cancelWhere}, which gives you the expression
 * and the conditions separately. Joining them is useful when you want to show
 * or graph both at once. With no conditions, you get just the equation,
 * `y = x`.
 *
 * @param variable - What the expression is equal to: the left side of the
 *   equation. Usually a name, such as `"y"`.
 * @param result - The value `cancelWhere` returned.
 *
 * @example
 * ```ts
 * import { cancelWhere, conditionOf } from "@bamboo-math/compute";
 * import { divide, power } from "@bamboo-math/structs";
 *
 * // x²/x
 * conditionOf("y", cancelWhere(divide(power("x", 2), "x")));
 * // → y = x ∧ x ≠ 0 (∧ means "and")
 * ```
 */
export function conditionOf(
  variable: SymbolNode | string,
  result: Conditional,
): Condition {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  const equation = eq(v, result.node);
  return result.where.length === 0 ? equation : and(equation, ...result.where);
}

const flipped: Record<RelationOperator, RelationOperator> = {
  eq: "eq",
  ne: "ne",
  lt: "gt",
  le: "ge",
  gt: "lt",
  ge: "le",
};

/** -1, 0 or 1 by the sign of a node with no symbols, if it's known. */
function signOf(node: Node): -1 | 0 | 1 | undefined {
  const exact = exactlyKnown(node, {});
  if (exact) return E.signOf(exact);
  const value = evaluateFloat(node, {});
  return Number.isNaN(value) ? undefined : (Math.sign(value) as -1 | 0 | 1);
}

/**
 * A relation of one link, solved for its one symbol when it's linear in it:
 * `x + 1 ≠ 0` is `x ≠ −1`, and `kπ ≥ 0` is `k ≥ 0`. Anything else is
 * itself.
 */
function solvedLink(relation: Relation): Relation {
  const [left, right] = relation.operands as [Node, Node];
  const [operator] = relation.operators as [RelationOperator];
  const symbols = freeSymbols(relation);
  if (symbols.length !== 1) return relation;
  const s = symbols[0]!;
  const key = keyOf(s);
  const coefficient: Monomial[] = [];
  const rest: Monomial[] = [];
  for (const m of polynomialOf(subtract(left, right))) {
    const own = m.factors.filter((f) => f.key === key);
    const others = m.factors.filter((f) => f.key !== key);
    if (others.some((f) => freeSymbols(f.base).length > 0)) return relation;
    if (own.length === 0) rest.push(m);
    else if (own.length === 1 && own[0]!.exponent === 1) {
      coefficient.push(monomial(m.coefficient, others));
    } else return relation;
  }
  const a = polynomialNode(coefficient);
  const sign = coefficient.length === 0 ? 0 : signOf(a);
  if (!sign) return relation;
  const b = polynomialNode(rest);
  const quotient = divide(negate(b), a);
  const value = exactlyWritten(quotient, {}) ?? simplifyArithmetic(quotient);
  return chain(s, sign < 0 ? flipped[operator] : operator, value);
}

/**
 * Conditions in their simplest form, each once: a relation linear in its
 * one symbol solved for it (`x + 1 ≠ 0` is `x ≠ −1`), and one with no
 * symbols left out when it holds (`2 ≠ 0`).
 */
export function tidyConditions(conditions: readonly Condition[]): Condition[] {
  const tidy: Condition[] = [];
  const seen = new Set<string>();
  for (const condition of conditions) {
    const simplest =
      condition.kind === "relation" && condition.operators.length === 1
        ? solvedLink(condition)
        : condition;
    if (freeSymbols(simplest).length === 0 && holds(simplest)) continue;
    const key = keyOf(simplest);
    if (seen.has(key)) continue;
    seen.add(key);
    tidy.push(simplest);
  }
  return tidy;
}
