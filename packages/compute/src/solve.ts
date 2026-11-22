import {
  divide,
  eq,
  equals,
  ge,
  ne,
  freeSymbols,
  integer,
  negate,
  plusMinus,
  sqrt,
  symbol,
  withStyle,
  type Node,
  type Relation,
  type SymbolNode,
  keyOf,
  type Condition,
} from "@math-libraries/structs";
import { tidyConditions } from "./conditions.js";
import { monomialNode, polynomialNode } from "./output.js";
import {
  combined,
  minus,
  monomial,
  polynomialOf,
  rootOf,
  scale,
  scaled,
  times,
  type Monomial,
  type Polynomial,
} from "./polynomial.js";
import * as Q from "./q.js";
import { mapChildren } from "./walk.js";

// Solving an equation for one variable, when it is linear or quadratic in that
// variable. `left - right` is read as a polynomial in the variable whose
// coefficients are polynomials in everything else, so `xy + y = 1` is linear
// in y with coefficient `x + 1`.

/** Why an equation can't be solved for a variable. */
export type SolveProblem =
  /** It isn't one equation, `a = b`. */
  | { readonly kind: "notEquation" }
  /** The variable isn't in it, once its terms are gathered on one side. */
  | { readonly kind: "noVariable" }
  /** The variable's highest power is more than 2. */
  | { readonly kind: "degree"; readonly degree: number }
  /** The variable is inside something it can't be taken out of, such as `sin y`. */
  | { readonly kind: "inside"; readonly node: Node };

/** What `solveFor` returns: the solved equation and each value, or why there are none. */
export type Solving =
  | {
      /** The equation solved, `variable = …`, with `±` where there are two values. */
      readonly solved: Relation;
      /**
       * Each value of the variable, with no `±`: one for a linear equation,
       * up to two for a quadratic one.
       */
      readonly solutions: readonly Node[];
      readonly problem?: undefined;
    }
  | {
      readonly solved?: undefined;
      readonly solutions: readonly [];
      /** Why the equation couldn't be solved. */
      readonly problem: SolveProblem;
    };

/** What `solveForWhere` returns: `solveFor`'s result, with its conditions. */
export type SolvingWhere = Solving & {
  /**
   * Where the solutions are the equation's: each coefficient divided by
   * isn't 0, and each square root's radicand isn't negative, solved for
   * its variable when it's linear in one. Empty when they hold wherever the
   * equation has a value, and for a problem.
   */
  readonly where: readonly Condition[];
};

/** The coefficients of `left - right` by powers of the variable: index 0 is the constant. */
type Coefficients = readonly Polynomial[];

const contains = (node: Node, variable: SymbolNode) =>
  freeSymbols(node).some((s) => equals(s, variable));

const nodeOf = (p: Polynomial): Node => polynomialNode(p);

const constantOf = (p: Polynomial): Q.Q | undefined =>
  p.length === 0
    ? Q.ZERO
    : p.length === 1 && p[0]!.factors.length === 0
      ? p[0]!.coefficient
      : undefined;

const leadingNegative = (p: Polynomial) =>
  p[0] !== undefined && Q.isNegative(p[0].coefficient);

/** `node` as a single equation, if it is one. */
function equationOf(node: Node): Relation | undefined {
  return node.kind === "relation" && node.operators.join() === "eq"
    ? node
    : undefined;
}

/**
 * The coefficients of `equation`'s `left - right` by powers of `variable`,
 * or why it isn't a polynomial equation in it of degree 1 or 2.
 */
function coefficientsOf(
  equation: Relation,
  variable: SymbolNode,
): Coefficients | SolveProblem {
  const [left, right] = equation.operands as [Node, Node];
  const key = keyOf(variable);
  const byPower: Monomial[][] = [];
  for (const m of minus(polynomialOf(left), polynomialOf(right))) {
    const inside = m.factors.find(
      (f) => f.key !== key && contains(f.base, variable),
    );
    if (inside) return { kind: "inside", node: inside.base };
    const exponent = m.factors.find((f) => f.key === key)?.exponent ?? 0;
    const rest = monomial(
      m.coefficient,
      m.factors.filter((f) => f.key !== key),
    );
    (byPower[exponent] ??= []).push(rest);
  }
  const coefficients = Array.from(byPower, (p) => combined(p ?? []));
  const degree = coefficients.length - 1;
  if (degree < 1) return { kind: "noVariable" };
  if (degree > 2) return { kind: "degree", degree };
  // Make the leading coefficient's first term positive: 2y = …, not -2y = ….
  const lead = coefficients[degree]!;
  return leadingNegative(lead)
    ? coefficients.map((p) => scaled(p, Q.q(-1n)))
    : coefficients;
}

/** `top / bottom`, divided out when `bottom` is a number. */
function quotient(top: Polynomial, bottom: Polynomial): Node {
  const c = constantOf(bottom);
  if (c && !Q.isZero(c)) return nodeOf(scaled(top, Q.div(Q.ONE, c)));
  return divide.fraction(nodeOf(top), nodeOf(bottom));
}

/** `top / bottom` with a node on top, left as is when `bottom` is 1. */
function over(top: Node, bottom: Polynomial): Node {
  const c = constantOf(bottom);
  return c && Q.isOne(c) ? top : divide.fraction(top, nodeOf(bottom));
}

/** A polynomial's exact square root, if it is one monomial with one. */
function exactRoot(p: Polynomial): Monomial | undefined {
  return p.length === 1 ? rootOf(p[0]!, 2) : undefined;
}

/**
 * The two values of a node with a `±`: the first `±b` replaced with `b`, then
 * with `−b` (structs ADR 0001). `a ± b` is the sum `a + (±b)`, so its values
 * are `a + b` and `a − b`. A node with no `±` has just itself.
 */
export function branchesOf(node: Node): Node[] {
  const [first, second] = [true, false].map((plus) => {
    let found = false;
    const walk = (n: Node): Node => {
      if (n.kind === "apply" && n.operator === "plusMinus" && !found) {
        found = true;
        const b = n.args[0]!;
        const value = plus ? b : negate(b);
        return n.style ? withStyle(value, n.style) : value;
      }
      return mapChildren(n, walk);
    };
    return { node: walk(node), found };
  });
  return first!.found ? [first!.node, second!.node] : [node];
}

interface Values {
  /** The value to write after `variable =`, with `±` for two. */
  readonly value: Node;
  readonly values: readonly Node[];
  /** What dividing and taking a square root needed. */
  readonly where: readonly Condition[];
}

/** `p ≠ 0`, when dividing by `p` needs it: when it isn't a number. */
const nonZero = (p: Polynomial): Condition[] =>
  constantOf(p) ? [] : [ne(nodeOf(p), 0)];

/** `radicand ≥ 0`, when a square root of it needs it: when it isn't a number. */
const nonNegative = (radicand: Node): Condition[] =>
  freeSymbols(radicand).length === 0 ? [] : [ge(radicand, 0)];

/** `by + c = 0 → y = -c/b`. */
function linear([c, b]: Coefficients): Values {
  const value = quotient(scaled(c!, Q.q(-1n)), b!);
  return { value, values: [value], where: nonZero(b!) };
}

/** `ay² + c = 0 → y = ±√(-c/a)`. */
function squareRoot([c, , a]: Coefficients): Values {
  const square = scaled(c!, Q.q(-1n));
  const k = constantOf(a!);
  const divided = nonZero(a!);
  const inside = k ? scaled(square, Q.div(Q.ONE, k)) : undefined;
  if (inside?.length === 0) {
    return { value: integer(0), values: [integer(0)], where: divided };
  }
  const root = inside && exactRoot(inside);
  if (root) {
    return {
      value: plusMinus(monomialNode(root)),
      values: [root, scale(root, Q.q(-1n))].map((m) => monomialNode(m)),
      // A monomial with a square root that's a monomial is a square, so
      // it's never negative.
      where: divided,
    };
  }
  const radicand = inside ? nodeOf(inside) : quotient(square, a!);
  const value = plusMinus(sqrt(radicand));
  return {
    value,
    values: branchesOf(value),
    where: [...divided, ...nonNegative(radicand)],
  };
}

/** `ay² + by + c = 0 → y = (-b ± √(b² - 4ac)) / 2a`. */
function quadraticFormula([c, b, a]: Coefficients): Values {
  const discriminant = minus(times(b!, b!), scaled(times(a!, c!), Q.q(4n)));
  const twiceA = scaled(a!, Q.q(2n));
  const negativeB = scaled(b!, Q.q(-1n));
  const divided = nonZero(a!);
  if (discriminant.length === 0) {
    const value = quotient(negativeB, twiceA);
    return { value, values: [value], where: divided };
  }
  const root = exactRoot(discriminant);
  const radical = root ? monomialNode(root) : sqrt(nodeOf(discriminant));
  const value = over(plusMinus(nodeOf(negativeB), radical), twiceA);
  const values = root
    ? [root, scale(root, Q.q(-1n))].map((r) =>
        quotient(combined([...negativeB, r]), twiceA),
      )
    : branchesOf(value);
  return {
    value,
    values,
    where: [...divided, ...nonNegative(nodeOf(discriminant))],
  };
}

/**
 * Solves an equation for `variable` when it is linear or quadratic in it,
 * treating every other symbol as a number: `xy + y = 1 → y = 1/(x + 1)` and
 * `x² + y² = 4 → y = ±√(4 - x²)`. An equation with the variable alone on one
 * side, such as `y = 2x + 1`, gives the other side as it is written, or each
 * of its two values for a `±`, as in `y = ±√(4 - x²)`.
 */
export function solveFor(
  equation: Node,
  variable: SymbolNode | string,
): Solving {
  const { where: _, ...solving } = solveForWhere(equation, variable);
  return solving;
}

/**
 * `solveFor`, with where its solutions are the equation's: `xy = 1` is
 * `y = 1/x` where `x ≠ 0`, and `y² = x` is `y = ±√x` where `x ≥ 0`.
 */
export function solveForWhere(
  equation: Node,
  variable: SymbolNode | string,
): SolvingWhere {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  const failed = (problem: SolveProblem): SolvingWhere => ({
    solutions: [],
    problem,
    where: [],
  });
  const relation = equationOf(equation);
  if (!relation) return failed({ kind: "notEquation" });
  const [left, right] = relation.operands as [Node, Node];
  for (const [side, other] of [
    [left, right],
    [right, left],
  ] as const) {
    if (equals(side, v) && !contains(other, v)) {
      return {
        solved: eq(side, other),
        solutions: branchesOf(other),
        where: [],
      };
    }
  }
  const coefficients = coefficientsOf(relation, v);
  if (!Array.isArray(coefficients)) {
    return failed(coefficients as SolveProblem);
  }
  const solve =
    coefficients.length === 2
      ? linear
      : coefficients[1]!.length === 0
        ? squareRoot
        : quadraticFormula;
  const { value, values, where } = solve(coefficients as Coefficients);
  return {
    solved: eq(v, value),
    solutions: values,
    where: tidyConditions(where),
  };
}
