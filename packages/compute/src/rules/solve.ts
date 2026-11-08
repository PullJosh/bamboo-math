import {
  apply,
  divide,
  eq,
  equals,
  freeSymbols,
  integer,
  plusMinus,
  sqrt,
  type Node,
  type Relation,
  type SymbolNode,
} from "@math-libraries/structs";
import {
  compareMonomials,
  isRational,
  keyOf,
  likeKey,
  monomial,
  monomialOf,
  multiplyMonomials,
  rootOf,
  scale,
  smallExponent,
  termsOf,
  type Monomial,
} from "../polynomial.js";
import * as Q from "../q.js";
import { asFactor, monomialNode, monomialTerm, sumOf } from "../output.js";
import { defineRule, type RuleContext } from "../rule.js";

// Solving an equation for one variable, when it is linear or quadratic in that
// variable. The rules act on the whole equation. The equation is read as a
// polynomial in the variable whose coefficients are polynomials in everything
// else, so `xy + y = 1` is linear in y with coefficient `x + 1`.

/** A sum of monomials with no two alike, in descending order. */
type Polynomial = readonly Monomial[];

/** Like terms combined, zeros dropped, in descending order. */
function combined(monomials: readonly Monomial[]): Monomial[] {
  const byKey = new Map<string, Monomial>();
  for (const m of monomials) {
    const key = likeKey(m);
    const existing = byKey.get(key);
    byKey.set(
      key,
      existing
        ? {
            ...existing,
            coefficient: Q.add(existing.coefficient, m.coefficient),
          }
        : m,
    );
  }
  return [...byKey.values()]
    .filter((m) => !Q.isZero(m.coefficient))
    .sort(compareMonomials);
}

const times = (a: Polynomial, b: Polynomial): Monomial[] =>
  combined(a.flatMap((m) => b.map((n) => multiplyMonomials(m, n))));

const scaled = (p: Polynomial, c: Q.Q): Monomial[] =>
  combined(p.map((m) => scale(m, c)));

const minus = (a: Polynomial, b: Polynomial): Monomial[] =>
  combined([...a, ...scaled(b, Q.q(-1n))]);

/**
 * `node` multiplied out as a polynomial. What can't be multiplied out, such
 * as `sin x` or `1/x`, is an opaque atom.
 */
function polynomialOf(node: Node): Monomial[] {
  if (node.kind === "apply") {
    const [a, b] = node.args;
    switch (node.operator) {
      case "add":
      case "subtract":
        return combined(
          termsOf(node).flatMap((t) => {
            const p = polynomialOf(t.node);
            return t.negative ? scaled(p, Q.q(-1n)) : p;
          }),
        );
      case "negate":
        return scaled(polynomialOf(a!), Q.q(-1n));
      case "multiply":
        return node.args
          .map(polynomialOf)
          .reduce<Monomial[]>((p, f) => times(p, f), [monomial(Q.ONE)]);
      case "power": {
        const e = smallExponent(b!);
        if (e === undefined || e > 16) break;
        const base = polynomialOf(a!);
        if (base.length === 0 && e === 0) break;
        let p: Monomial[] = [monomial(Q.ONE)];
        for (let i = 0; i < e; i++) p = times(p, base);
        return p;
      }
      case "divide":
        if (isRational(b!) && !Q.isZero(Q.qOf(b))) {
          return scaled(polynomialOf(a!), Q.div(Q.ONE, Q.qOf(b)));
        }
        break;
    }
  }
  return combined([monomialOf(node)]);
}

const nodeOf = (p: Polynomial): Node =>
  sumOf(p.map((m) => monomialTerm(m))).node;

const constantOf = (p: Polynomial): Q.Q | undefined =>
  p.length === 0
    ? Q.ZERO
    : p.length === 1 && p[0]!.factors.length === 0
      ? p[0]!.coefficient
      : undefined;

const leadingNegative = (p: Polynomial) =>
  p[0] !== undefined && Q.isNegative(p[0].coefficient);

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

/** The coefficients of `left - right` by powers of `variable`: index 0 is the constant. */
export type Coefficients = readonly Polynomial[];

const contains = (node: Node, variable: SymbolNode) =>
  freeSymbols(node).some((s) => equals(s, variable));

/** `node` as a single equation, if it is one. */
export function equationOf(node: Node): Relation | undefined {
  return node.kind === "relation" && node.operators.join() === "eq"
    ? node
    : undefined;
}

/**
 * The coefficients of `equation`'s `left - right` by powers of `variable`,
 * or why it isn't a polynomial equation in it of degree 1 or 2.
 */
export function coefficientsOf(
  node: Node,
  variable: SymbolNode,
): Coefficients | SolveProblem {
  const equation = equationOf(node);
  if (!equation) return { kind: "notEquation" };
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

/** The two values of a node with one `±`: with `+`, then with `-`. */
export function branchesOf(node: Node): Node[] {
  const [first, second] = [true, false].map((plus) => {
    let found = false;
    const walk = (n: Node): Node => {
      if (n.kind === "apply" && n.operator === "plusMinus" && !found) {
        found = true;
        const [a, b] = n.args as [Node, Node | undefined];
        if (b === undefined) return plus ? a : apply("negate", [a]);
        return apply(plus ? "add" : "subtract", [a, b], n.style);
      }
      if (n.kind === "apply") return { ...n, args: n.args.map(walk) };
      return n;
    };
    return { node: walk(node), found };
  });
  return first!.found ? [first!.node, second!.node] : [node];
}

const variableOf = (context: RuleContext): SymbolNode | undefined =>
  context.settings?.variable;

/** The coefficients a solving rule reads, if the equation has `degree`. */
function polynomialEquation(
  node: Node,
  context: RuleContext,
  degree: number,
): { variable: SymbolNode; coefficients: Coefficients } | undefined {
  const variable = variableOf(context);
  if (!variable) return undefined;
  const coefficients = coefficientsOf(node, variable);
  if (!Array.isArray(coefficients) || coefficients.length !== degree + 1) {
    return undefined;
  }
  return { variable, coefficients: coefficients as Coefficients };
}

/** `expression = variable` with `variable` nowhere else: `5 = 2y + 1 → 2y + 1 = 5`. */
export const swapSides = defineRule({
  id: "solve.swapSides",
  validity: "valid",
  match(node, context) {
    const variable = variableOf(context);
    const equation = equationOf(node);
    if (!variable || !equation) return undefined;
    const [left, right] = equation.operands as [Node, Node];
    if (contains(left, variable) || !contains(right, variable)) return;
    return {};
  },
  rewrite(node) {
    const [left, right] = (node as Relation).operands as [Node, Node];
    return {
      result: eq(right, left),
      highlights: [
        { before: [["operands", 0]], after: [["operands", 1]] },
        { before: [["operands", 1]], after: [["operands", 0]] },
      ],
    };
  },
  describe: () => ["Swap the sides"],
});

/** `a = b → a - b = 0`, so a polynomial in the variable is on one side. */
export const subtractRightSide = defineRule({
  id: "solve.subtractRightSide",
  validity: "valid",
  match(node) {
    const equation = equationOf(node);
    if (!equation) return undefined;
    const right = equation.operands[1]!;
    if (isRational(right) && Q.isZero(Q.qOf(right))) return undefined;
    return { term: right };
  },
  rewrite(node, { term }) {
    const left = (node as Relation).operands[0]!;
    return {
      result: eq(apply("subtract", [left, asFactor(term)]), integer(0)),
      highlights: [
        { before: [["operands", 0]], after: [["operands", 0, "args", 0]] },
        { before: [["operands", 1]], after: [["operands", 0, "args", 1]] },
      ],
    };
  },
  describe: ({ term }) => ["Subtract ", { math: term }, " from both sides"],
});

/** `by + c = 0 → y = -c/b`. */
export const solveLinear = defineRule({
  id: "solve.linear",
  validity: "valid",
  match(node, context) {
    const found = polynomialEquation(node, context, 1);
    if (!found) return undefined;
    const [c, b] = found.coefficients as [Polynomial, Polynomial];
    const value = quotient(scaled(c, Q.q(-1n)), b);
    return {
      variable: found.variable,
      coefficient: nodeOf(b),
      /** The constant term, moved to the other side by adding or subtracting it. */
      constant: nodeOf(leadingNegative(c) ? scaled(c, Q.q(-1n)) : c),
      add: leadingNegative(c),
      value,
      values: [value],
    };
  },
  rewrite: (_node, { variable, value }) => ({ result: eq(variable, value) }),
  describe: ({ variable, coefficient, constant, add }) => {
    const steps: (string | { math: Node })[] = [];
    if (!(isRational(constant) && Q.isZero(Q.qOf(constant)))) {
      steps.push(
        add ? "Add " : "Subtract ",
        { math: constant },
        add ? " to both sides" : " from both sides",
      );
    }
    if (!(isRational(coefficient) && Q.isOne(Q.qOf(coefficient)))) {
      steps.push(
        steps.length > 0
          ? ", then divide both sides by "
          : "Divide both sides by ",
        { math: coefficient },
      );
    }
    return steps.length > 0 ? steps : ["Solve for ", { math: variable }];
  },
});

/** `ay² + c = 0 → y = ±√(-c/a)`. */
export const solveSquareRoot = defineRule({
  id: "solve.squareRoot",
  validity: "valid",
  match(node, context) {
    const found = polynomialEquation(node, context, 2);
    if (!found) return undefined;
    const [c, b, a] = found.coefficients as [
      Polynomial,
      Polynomial,
      Polynomial,
    ];
    if (b.length > 0) return undefined;
    const square = scaled(c, Q.q(-1n));
    const k = constantOf(a);
    const inside = k ? scaled(square, Q.div(Q.ONE, k)) : undefined;
    const root = inside && exactRoot(inside);
    const squared = inside ? nodeOf(inside) : quotient(square, a);
    let value: Node;
    let values: Node[];
    if (inside?.length === 0) {
      value = integer(0);
      values = [value];
    } else if (root) {
      value = plusMinus(monomialNode(root));
      values = [root, scale(root, Q.q(-1n))].map((m) => monomialNode(m));
    } else {
      value = plusMinus(sqrt(squared));
      values = branchesOf(value);
    }
    return { variable: found.variable, square: squared, value, values };
  },
  rewrite: (_node, { variable, value }) => ({ result: eq(variable, value) }),
  describe: ({ variable, square }) => [
    "Take the square root of both sides of ",
    { math: eq(apply("power", [variable, integer(2)]), square) },
  ],
});

/** `ay² + by + c = 0 → y = (-b ± √(b² - 4ac)) / 2a`. */
export const solveQuadraticFormula = defineRule({
  id: "solve.quadraticFormula",
  validity: "valid",
  match(node, context) {
    const found = polynomialEquation(node, context, 2);
    if (!found) return undefined;
    const [c, b, a] = found.coefficients as [
      Polynomial,
      Polynomial,
      Polynomial,
    ];
    if (b.length === 0) return undefined;
    const discriminant = minus(times(b, b), scaled(times(a, c), Q.q(4n)));
    const twiceA = scaled(a, Q.q(2n));
    const negativeB = scaled(b, Q.q(-1n));
    const root = exactRoot(discriminant);
    let value: Node;
    let values: Node[];
    if (discriminant.length === 0) {
      value = quotient(negativeB, twiceA);
      values = [value];
    } else {
      const radical = root ? monomialNode(root) : sqrt(nodeOf(discriminant));
      value = over(plusMinus(nodeOf(negativeB), radical), twiceA);
      values = root
        ? [root, scale(root, Q.q(-1n))].map((r) =>
            quotient(combined([...negativeB, r]), twiceA),
          )
        : branchesOf(value);
    }
    return {
      variable: found.variable,
      a: nodeOf(a),
      b: nodeOf(b),
      c: nodeOf(c),
      value,
      values,
    };
  },
  rewrite: (_node, { variable, value }) => ({ result: eq(variable, value) }),
  describe: ({ a, b, c }) => [
    "Use the quadratic formula with a = ",
    { math: a },
    ", b = ",
    { math: b },
    " and c = ",
    { math: c },
  ],
});

export const solvingRules = [
  swapSides,
  subtractRightSide,
  solveLinear,
  solveSquareRoot,
  solveQuadraticFormula,
] as const;
