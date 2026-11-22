import {
  and,
  divide,
  eq,
  freeSymbols,
  ge,
  gt,
  keyOf,
  le,
  lt,
  ne,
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
import { exactlyWritten, exactNumber } from "./exact.js";
import { evaluateFloat } from "./float.js";
import { holds } from "./holds.js";
import { polynomialNode } from "./output.js";
import { monomial, polynomialOf, type Monomial } from "./polynomial.js";

// Results that hold only under conditions: `x²/x` cancels to `x` where
// `x ≠ 0`, and `xy = 1` solves to `y = 1/x` where `x ≠ 0`. The conditions
// sit beside the node, not in it, since structs record what was written.

/**
 * A result of an operation that can lose a condition, with what it lost:
 * `node` is what it gave, and equals what it was given wherever `where`
 * holds and that had a value. `where` is empty when it holds wherever the
 * input had a value.
 */
export interface Conditional {
  readonly node: Node;
  readonly where: readonly Condition[];
}

/**
 * A result as one condition on `variable`: `variable = node`, and each of
 * its conditions. `cancelWhere(x²/x)` for y is `y = x ∧ x ≠ 0`.
 */
export function conditionOf(
  variable: SymbolNode | string,
  result: Conditional,
): Condition {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  const equation = eq(v, result.node);
  return result.where.length === 0 ? equation : and(equation, ...result.where);
}

const builders: Record<RelationOperator, (a: Node, b: Node) => Relation> = {
  eq,
  ne,
  lt,
  le,
  gt,
  ge,
};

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
  const exact = exactNumber(node, {});
  if (!("reason" in exact)) return E.signOf(exact);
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
  return builders[sign < 0 ? flipped[operator] : operator](s, value);
}

/**
 * Conditions in their simplest form, each once: a relation linear in its
 * one symbol solved for it (`x + 1 ≠ 0` is `x ≠ −1`), and one with no
 * symbols left out when it holds (`2 ≠ 0`).
 */
export function tidyConditions(conditions: readonly Condition[]): Condition[] {
  const tidied: Condition[] = [];
  for (const condition of conditions) {
    const simplest =
      condition.kind === "relation" && condition.operators.length === 1
        ? solvedLink(condition)
        : condition;
    if (freeSymbols(simplest).length === 0 && holds(simplest)) continue;
    if (tidied.some((c) => keyOf(c) === keyOf(simplest))) continue;
    tidied.push(simplest);
  }
  return tidied;
}
