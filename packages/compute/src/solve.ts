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
  root as rootNode,
  symbol,
  withStyle,
  type Node,
  type Relation,
  type SymbolNode,
  keyOf,
  type Condition,
} from "@bamboo-math/structs";
import { tidyConditions } from "./conditions.js";
import { monomialNode, polynomialNode } from "./output.js";
import {
  combined,
  isApply,
  minus,
  monomial,
  type Monomial,
  type Polynomial,
  polynomialOf,
  rootOf,
  scale,
  scaled,
  times,
} from "./polynomial.js";
import * as Q from "./q.js";
import { mapChildren } from "./walk.js";

// Solving an equation for one variable, when it is linear or quadratic in that
// variable, or has only one power of it or of it plus something, which a root undoes. `left - right`
// is read as a polynomial in the variable whose coefficients are polynomials
// in everything else, so `xy + y = 1` is linear in y with coefficient `x + 1`.

/**
 * Explains why {@link solveFor} couldn't solve an equation. Check its `kind` to
 * decide what to tell the person who entered the equation:
 *
 * - `notEquation`: it isn't a single equation. You passed an inequality,
 *   several equations at once, a chain such as `a = b = c`, or something else.
 * - `noVariable`: the variable isn't in the equation, or it cancels out, as in
 *   `x + 1 = x + 2`.
 * - `degree`: the variable is raised to a power above 2 in a way that can't be
 *   undone by taking a root, as in `y³ + y = x`. `degree` is the highest power.
 * - `inside`: the variable is inside something that `solveFor` can't undo, such
 *   as `sin y` or `2^y`. `node` is that part of the equation.
 *
 * {@link solveSet} can solve some equations that give `degree` or `inside`
 * here.
 */
export type SolveProblem =
  | { readonly kind: "notEquation" }
  | { readonly kind: "noVariable" }
  | { readonly kind: "degree"; readonly degree: number }
  | { readonly kind: "inside"; readonly node: Node };

/**
 * A `Solving` is what {@link solveFor} returns: either the solutions, or a
 * `problem` that says why there are none. Check `problem` first.
 *
 * If the equation was solved:
 *
 * - `solved` is the answer as one equation, such as `x = ±2`. It's good for
 *   display.
 * - `solutions` lists each value separately, such as `2` and `−2`. Use it to
 *   calculate with them.
 * - `where` lists the conditions the solutions depend on. For example, solving
 *   `xy = 1` for `y` divides by `x`, so `x ≠ 0`. It's often empty.
 *
 * If it wasn't, `problem` is a {@link SolveProblem}, and `solutions` and
 * `where` are empty.
 */
export type Solving = (
  | {
      /**
       * The answer as one equation, `variable = …`. Two values are written
       * together with `±`, as in `x = ±2`. That can leave some arithmetic
       * undone, as in `x = (5 ± 1)/2`, where `solutions` has `3` and `2`.
       */
      readonly solved: Relation;
      /**
       * Each value of the variable, without `±`. There are one or two, and a
       * repeated value is listed once.
       */
      readonly solutions: readonly Node[];
      readonly problem?: undefined;
    }
  | {
      readonly solved?: undefined;
      readonly solutions: readonly [];
      /** Why the equation couldn't be solved. */
      readonly problem: SolveProblem;
    }
) & {
  /**
   * The conditions under which `solutions` are right. There's one for each
   * expression that was divided by, which can't be `0`, and one for each
   * expression under an even root, which can't be negative. Simple ones are
   * solved for their symbol, so you get `x ≠ −1` instead of `x + 1 ≠ 0`.
   *
   * Empty when the solutions are always right, and when there's a `problem`.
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
 * or why it isn't a polynomial equation in it that can be solved: one of
 * degree 1 or 2, or one power of it plus something, as `(x + y)³ = 1` is.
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
  if (degree > 2 && !shiftOf(coefficients)) return { kind: "degree", degree };
  // Make the leading coefficient's first term positive: 2y = …, not -2y = ….
  const lead = coefficients[degree]!;
  return leadingNegative(lead)
    ? coefficients.map((p) => scaled(p, Q.q(-1n)))
    : coefficients;
}

/**
 * The `s` that makes these the coefficients of `a(y + s)ⁿ + c`, if there is
 * one: 0 for `ay³ + c`. Only a number `a` has an `s` other than 0 here.
 */
function shiftOf(coefficients: Coefficients): Polynomial | undefined {
  const degree = coefficients.length - 1;
  const between = coefficients.slice(1, -1);
  if (between.every((p) => p.length === 0)) return [];
  const a = constantOf(coefficients[degree]!);
  if (!a) return undefined;
  const s = scaled(
    coefficients[degree - 1]!,
    Q.div(Q.ONE, Q.mul(a, Q.q(BigInt(degree)))),
  );
  // Each coefficient going down from aⁿ's: a · C(n, k) · sᵏ.
  let expected: Polynomial = scaled([monomial(Q.ONE, [])], a);
  for (let k = 1; k < degree; k++) {
    const ratio = Q.div(Q.q(BigInt(degree - k + 1)), Q.q(BigInt(k)));
    expected = scaled(times(expected, s), ratio);
    if (minus(coefficients[degree - k]!, expected).length > 0) return undefined;
  }
  return s;
}

/** `top / bottom`, divided out when `bottom` is a number. */
function quotient(top: Polynomial, bottom: Polynomial): Node {
  const c = constantOf(bottom);
  if (c && !Q.isZero(c)) return nodeOf(scaled(top, Q.div(Q.ONE, c)));
  return divide(nodeOf(top), nodeOf(bottom));
}

/** `top / bottom` with a node on top, left as is when `bottom` is 1. */
function over(top: Node, bottom: Polynomial): Node {
  const c = constantOf(bottom);
  return c && Q.isOne(c) ? top : divide(top, nodeOf(bottom));
}

/** A polynomial's exact `index`th root, if it is one monomial with one. */
function exactRoot(p: Polynomial, index: number): Monomial | undefined {
  return p.length === 1 ? rootOf(p[0]!, index) : undefined;
}

/**
 * The two values of a node with a `±`: the first `±b` replaced with `b`, then
 * with `−b` (structs ADR 0001). `a ± b` is the sum `a + (±b)`, so its values
 * are `a + b` and `a − b`. A node with no `±` has just itself.
 */
function branchesOf(node: Node): Node[] {
  const [first, second] = [true, false].map((plus) => {
    let found = false;
    const walk = (n: Node): Node => {
      if (isApply(n, "plusMinus") && !found) {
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

/** `radicand ≥ 0`, when an even root of it needs it: when it isn't a number. */
const nonNegative = (radicand: Node): Condition[] =>
  freeSymbols(radicand).length === 0 ? [] : [ge(radicand, 0)];

/** `by + c = 0 → y = -c/b`. */
function linear([c, b]: Coefficients): Values {
  const value = quotient(scaled(c!, Q.q(-1n)), b!);
  return { value, values: [value], where: nonZero(b!) };
}

/** `ayⁿ + c = 0 → y = ⁿ√(-c/a)`, with a `±` when `n` is even. */
function onePower(coefficients: Coefficients): Values {
  const index = coefficients.length - 1;
  const isEven = index % 2 === 0;
  const a = coefficients[index]!;
  const power = scaled(coefficients[0]!, Q.q(-1n));
  const k = constantOf(a);
  const divided = nonZero(a);
  if (power.length === 0) {
    return { value: integer(0), values: [integer(0)], where: divided };
  }
  // `±` the root when both signs of it solve the equation.
  const signed = (root: Node, where: readonly Condition[]): Values => {
    const value = isEven ? plusMinus(root) : root;
    return { value, values: branchesOf(value), where };
  };
  const inside = k ? scaled(power, Q.div(Q.ONE, k)) : undefined;
  const root = inside && exactRoot(inside, index);
  if (root) {
    const value = monomialNode(root);
    return {
      value: isEven ? plusMinus(value) : value,
      values: isEven
        ? [root, scale(root, Q.q(-1n))].map((m) => monomialNode(m))
        : [value],
      // A monomial with an even root that's a monomial is an even power, so
      // it's never negative.
      where: divided,
    };
  }
  // The same for a fraction of two, as `(xy)³ = 1` gives `1/x`.
  const [top, bottom] = [exactRoot(power, index), exactRoot(a, index)];
  if (top && bottom) return signed(quotient([top], [bottom]), divided);
  const radicand = inside ? nodeOf(inside) : quotient(power, a);
  return signed(rootNode(radicand, index), [
    ...divided,
    ...(isEven ? nonNegative(radicand) : []),
  ]);
}

/** `a(y + s)ⁿ + c = 0 → y = −s + ⁿ√(−c/a)`, given the coefficients multiplied out. */
function shiftedPower(coefficients: Coefficients): Values {
  const s = shiftOf(coefficients)!;
  if (s.length === 0) return onePower(coefficients);
  const a = coefficients.at(-1)!;
  let power = a;
  for (let i = 1; i < coefficients.length; i++) power = times(power, s);
  const { values, where } = onePower([
    minus(coefficients[0]!, power),
    ...coefficients.slice(1, -1).map(() => []),
    a,
  ]);
  const back = scaled(s, Q.q(-1n));
  const each = values.map((v) =>
    nodeOf(combined([...polynomialOf(v), ...back])),
  );
  return {
    value: values.length === 1 ? each[0]! : plusMinus(nodeOf(back), values[0]!),
    values: each,
    where,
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
  const root = exactRoot(discriminant, 2);
  const radical = root ? monomialNode(root) : rootNode(nodeOf(discriminant), 2);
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
 * Solves an equation for one variable. For example, solving `2x = 3` for `x`
 * gives `x = 3/2`, and solving `F = ma` for `a` gives `a = F/m`.
 *
 * It treats every other letter as a number it doesn't know, so it can rearrange
 * formulas as well as find values. It can solve:
 *
 * - linear equations, such as `xy + y = 1` for `y`, which gives `y = 1/(x + 1)`
 * - quadratic equations, with the quadratic formula where it's needed
 * - equations with a single higher power, such as `x³ + y³ = 1` for `y`, which
 *   gives `y = ∛(−x³ + 1)`, or a power of a sum, such as `(x + y)³ = 8`
 *
 * For anything else, the result has a `problem` that says why. It can't solve
 * inequalities, equations such as `sin x = 0`, or `x³ = x`. {@link solveSet}
 * can, and gives you all the solutions as a set.
 *
 * Some answers are only right under a condition, and the result lists those in
 * `where`. For example, `xy = 1` gives `y = 1/x` where `x ≠ 0`, and `y² = x`
 * gives `y = ±√x` where `x ≥ 0`.
 *
 * Solutions aren't checked to be real numbers, so `x² + 1 = 0` gives
 * `x = ±√(−1)`. To find out, pass each one to {@link evaluateExact}, which
 * returns `undefined` if it isn't real. An odd root gives only its one real
 * value.
 *
 * If the variable is already alone on one side, as in `y = 2x + 1`, the other
 * side comes back as it was written, and a `±` in it is split into two
 * solutions.
 *
 * @param equation - The equation, as a struct (an object that describes what
 *   math means). You can build one with `eq` from `@bamboo-math/structs`.
 * @param variable - The variable to solve for, usually as its name, such as
 *   `"x"`.
 * @returns The solutions, or a `problem`. Check `problem` first.
 *
 * @example
 * ```ts
 * import { solveFor } from "@bamboo-math/compute";
 * import { eq, power } from "@bamboo-math/structs";
 *
 * // x² = 4
 * const result = solveFor(eq(power("x", 2), 4), "x");
 * if (result.problem) {
 *   console.log("Couldn't solve it:", result.problem.kind);
 * } else {
 *   result.solved; // → x = ±2
 *   result.solutions; // → [2, −2]
 * }
 * ```
 */
export function solveFor(
  equation: Node,
  variable: SymbolNode | string,
): Solving {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  const failed = (problem: SolveProblem): Solving => ({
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
      : coefficients.length > 3 || coefficients[1]!.length === 0
        ? shiftedPower
        : quadraticFormula;
  const { value, values, where } = solve(coefficients as Coefficients);
  return {
    solved: eq(v, value),
    solutions: values,
    where: tidyConditions(where),
  };
}
