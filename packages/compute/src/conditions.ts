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
} from "@math-libraries/structs";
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
 * AI-GENERATED DESCRIPTION: The result of an operation that can widen the
 * domain, such as {@link cancelWhere}, together with the conditions it would
 * otherwise lose. For example cancelling `x²/x` gives `x` where `x ≠ 0`.
 */
export interface Conditional {
  /** AI-GENERATED DESCRIPTION: What the operation gave. */
  readonly node: Node;
  /**
   * AI-GENERATED DESCRIPTION: The conditions under which `node` equals the
   * input, wherever the input has a value. Every condition must hold. A
   * condition linear in one symbol is solved for it, as in `x ≠ −1`.
   *
   * Empty when `node` equals the input wherever the input has a value.
   */
  readonly where: readonly Condition[];
}

/**
 * AI-GENERATED DESCRIPTION: Writes a {@link Conditional} as one condition,
 * `variable = node` joined with `and` to each of its conditions. For example
 * the result of `cancelWhere(x²/x)` with `y` gives `y = x ∧ x ≠ 0`, and a
 * result with no conditions gives just the equation.
 *
 * @param variable - The left side of the equation, as a symbol or its name.
 *
 * @example
 * ```ts
 * import { cancelWhere, conditionOf } from "@math-libraries/compute";
 * import { divide, power } from "@math-libraries/structs";
 *
 * conditionOf("y", cancelWhere(divide(power("x", 2), "x")));
 * // → y = x ∧ x ≠ 0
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
