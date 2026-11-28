import {
  add,
  apply,
  integer,
  negate,
  power,
  withStyle,
  type Apply,
  type Node,
  type Rational,
} from "@math-libraries/structs";
import { isApply, isRational, type Monomial, type Term } from "./polynomial.js";
import * as Q from "./q.js";

// Builders for the nodes operations produce, in the canonical shapes of
// structs ADR 0001: a negative term is a negation in a sum, which printers
// write as subtraction. New structure has no style, which printers write in
// textbook form, such as `2x` for coefficient times variable. Compute never adds or reads
// grouping brackets: printers put a sum that's a factor in brackets
// themselves. Style from the nodes being rewritten is carried over where it
// applies.

type Multiplication = NonNullable<
  NonNullable<Apply<"multiply">["style"]>["sign"]
>;

/**
 * A rational with value `value`, written like `like` where that still makes
 * sense: decimals stay decimals and fractions stay fractions.
 */
export function styledRational(
  value: Q.Q,
  like: readonly Rational[],
): Rational {
  if (Q.isInteger(value)) return Q.toRational(value);
  // Fractions win over decimals, and decimals over integers (0.5 · 3 is 1.5).
  // The style is a formatting choice, so the digits come from the value.
  const notations = new Set(like.map((r) => r.style?.notation));
  const notation =
    notations.has("fraction") || notations.has("mixed")
      ? "fraction"
      : notations.has("decimal") && Q.terminates(value)
        ? "decimal"
        : undefined;
  const plain = Q.toRational(value);
  return notation ? withStyle(plain, { notation }) : plain;
}

/** `base` to the power `exponent`, or `base` itself for 1. */
export function powerNode(base: Node, exponent: number): Node {
  return exponent === 1 ? base : power(base, integer(exponent));
}

/** The multiplication style of `node`, if it is a product written some way. */
function multiplicationOf(node: Node | undefined): Multiplication | undefined {
  return node?.kind === "apply" && node.operator === "multiply"
    ? node.style?.sign
    : undefined;
}

/**
 * The product of `factors`, or the one factor itself. It's written with
 * `multiplication` if that's `×` or `·`, and otherwise has no sign, which
 * printers write in textbook form, implicitly where that reads (structs
 * ADR 0002), so compute never records `implicit` itself.
 */
export function product(
  factors: readonly Node[],
  multiplication?: Multiplication,
): Node {
  if (factors.length === 0) return integer(1);
  if (factors.length === 1) return factors[0]!;
  return multiplication === undefined || multiplication === "implicit"
    ? apply("multiply", factors)
    : apply("multiply", factors, { sign: multiplication });
}

/** The rational coefficients written in a node, for carrying their notation. */
export function coefficientsIn(node: Node): Rational[] {
  if (isRational(node)) return [node];
  if (
    node.kind === "apply" &&
    (node.operator === "multiply" || node.operator === "negate")
  ) {
    return node.args.flatMap(coefficientsIn);
  }
  return [];
}

export interface MonomialOptions {
  /** Nodes whose number notation and multiplication style to follow. */
  readonly like?: readonly Node[];
}

/** The factors of a monomial's variable part, as nodes. */
export function factorNodes(m: Monomial): Node[] {
  return m.factors.map((f) => powerNode(f.base, f.exponent));
}

/**
 * A monomial as a node: `3x²y`, `-x`, `½x`, or `6`. A coefficient of 1 is
 * left out and -1 becomes a negation.
 */
export function monomialNode(m: Monomial, options: MonomialOptions = {}): Node {
  const like = options.like ?? [];
  const multiplication = like
    .map(multiplicationOf)
    .find((s) => s !== undefined && s !== "implicit");
  const factors = factorNodes(m);
  const c = m.coefficient;
  const numbers = like.flatMap(coefficientsIn);
  if (factors.length === 0) return styledRational(c, numbers);
  if (Q.isOne(c)) return product(factors, multiplication);
  if (Q.eqQ(c, Q.q(-1n))) return negate(product(factors, multiplication));
  return product([styledRational(c, numbers), ...factors], multiplication);
}

/** A monomial as a term: its magnitude, subtracted when negative. */
export function monomialTerm(m: Monomial, options: MonomialOptions = {}): Term {
  const negative = Q.isNegative(m.coefficient);
  const magnitude = negative ? { ...m, coefficient: Q.neg(m.coefficient) } : m;
  return { node: monomialNode(magnitude, options), negative };
}

/** `-node`, written as a negative number or coefficient where there is one. */
export function negated(node: Node): Node {
  if (isRational(node)) return styledRational(Q.neg(Q.qOf(node)), [node]);
  if (isApply(node, "negate")) return node.args[0]!;
  if (isApply(node, "multiply")) {
    const [first, ...rest] = node.args;
    if (first && isRational(first)) {
      const value = Q.neg(Q.qOf(first));
      if (Q.isOne(value)) return product(rest, node.style?.sign);
      return { ...node, args: [styledRational(value, [first]), ...rest] };
    }
  }
  return negate(node);
}

/**
 * A sum of terms, each negative one after the first negated, so it's written
 * as subtraction: `x² - x - 6`. The first term, if negative, is written as a
 * negative number or coefficient where there is one. One term is itself, and
 * no terms is 0.
 */
export function sumOf(terms: readonly Term[]): Node {
  const [first, ...rest] = terms;
  if (!first) return integer(0);
  const head = first.negative ? negated(first.node) : first.node;
  if (rest.length === 0) return head;
  return add(
    head,
    ...rest.map((term) => (term.negative ? negate(term.node) : term.node)),
  );
}

/** A polynomial as a sum of monomials, each written like `like`. */
export const polynomialNode = (
  monomials: readonly Monomial[],
  options: MonomialOptions = {},
): Node => sumOf(monomials.map((m) => monomialTerm(m, options)));
