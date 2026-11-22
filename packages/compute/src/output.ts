import {
  apply,
  decimal,
  grouped,
  integer,
  negate,
  power,
  rationalFromBigInts,
  type ApplyStyle,
  type Node,
  type Rational,
} from "@math-libraries/structs";
import { isRational, isSum, type Monomial, type Term } from "./polynomial.js";
import * as Q from "./q.js";

// Builders for the nodes operations produce. New structure uses textbook
// defaults: `subtract` for negative terms, implicit multiplication for
// coefficient times variable, and round brackets on sums that are factors.
// Style from the nodes being rewritten is carried over where it applies.

type Multiplication = NonNullable<ApplyStyle["multiplication"]>;

/**
 * A rational with value `value`, written like `like` where that still makes
 * sense: decimals stay decimals and fractions stay fractions.
 */
export function styledRational(
  value: Q.Q,
  like: readonly Rational[] = [],
): Rational {
  const notations = like.map((r) => r.style?.notation);
  if (Q.isInteger(value)) {
    return notations.includes("integer")
      ? integer(value.n)
      : rationalFromBigInts(value.n, 1n);
  }
  // Decimals win over integers (0.5 · 3 is 1.5) but not over fractions.
  const fractions = notations.some((n) => n === "fraction" || n === "mixed");
  if (notations.includes("decimal") && !fractions && Q.terminates(value)) {
    return decimal(Q.decimalDigits(value));
  }
  if (fractions) {
    return rationalFromBigInts(value.n, value.d, {
      notation: "fraction",
      numerator: String(value.n),
      denominator: String(value.d),
    });
  }
  return rationalFromBigInts(value.n, value.d);
}

/**
 * A sum written as a factor: in round brackets unless it already has some.
 * Adding them is idempotent, so a sum the parser already grouped keeps
 * exactly the brackets it was written with.
 */
export function asFactor(node: Node): Node {
  return isSum(node) && !node.style?.grouped ? grouped(node) : node;
}

/**
 * `node` without the outermost pair of brackets it had as a factor, the pair
 * `asFactor` gives a sum. Any pairs inside it were written, so they stay.
 */
export function withoutFactorBrackets(node: Node): Node {
  const brackets = node.style?.grouped;
  if (!brackets) return node;
  const [, ...inside] = brackets;
  const { grouped: _, ...style } = node.style;
  const kept = inside.length > 0 ? { ...style, grouped: inside } : style;
  return { ...node, style: kept } as Node;
}

/** `base` to the power `exponent`, or `base` itself for 1. */
export function powerNode(base: Node, exponent: number): Node {
  return exponent === 1 ? base : power(asFactor(base), integer(exponent));
}

/** The multiplication style of `node`, if it is a product written some way. */
export function multiplicationOf(
  node: Node | undefined,
): Multiplication | undefined {
  return node?.kind === "apply" && node.operator === "multiply"
    ? node.style?.multiplication
    : undefined;
}

/** The product of `factors`, or the one factor itself. */
export function product(
  factors: readonly Node[],
  multiplication: Multiplication = "implicit",
): Node {
  if (factors.length === 0) return integer(1);
  if (factors.length === 1) return factors[0]!;
  return apply("multiply", factors, { multiplication });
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
  const multiplication =
    like
      .map(multiplicationOf)
      .find((s) => s !== undefined && s !== "implicit") ?? "implicit";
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
  if (node.kind === "apply" && node.operator === "negate") return node.args[0]!;
  if (node.kind === "apply" && node.operator === "multiply") {
    const [first, ...rest] = node.args;
    if (first && isRational(first)) {
      const value = Q.neg(Q.qOf(first));
      if (Q.isOne(value)) return product(rest, node.style?.multiplication);
      return { ...node, args: [styledRational(value, [first]), ...rest] };
    }
  }
  return negate(node);
}

/**
 * A sum of terms, with `subtract` for negative ones: `x² - x - 6`. The first
 * term, if negative, is written negated. No terms is 0.
 */
export function sumOf(terms: readonly Term[]): Node {
  const [first, ...rest] = terms;
  if (!first) return integer(0);
  let node: Node = first.negative ? negated(first.node) : first.node;
  let open = false;
  for (const term of rest) {
    if (!term.negative && open && node.kind === "apply") {
      node = { ...node, args: [...node.args, term.node] };
      continue;
    }
    node = apply(term.negative ? "subtract" : "add", [node, term.node]);
    open = !term.negative;
  }
  return node;
}

/** A sum of terms in round brackets, as a factor. */
export const groupedSum = (terms: readonly Term[]): Node =>
  asFactor(sumOf(terms));

/** A polynomial as a sum of monomials, each written like `like`. */
export const polynomialNode = (
  monomials: readonly Monomial[],
  options: MonomialOptions = {},
): Node => sumOf(monomials.map((m) => monomialTerm(m, options)));

/**
 * `node` with the grouping brackets of `like`, if it had any and `node` has
 * none of its own.
 */
export function keepGrouping(node: Node, like: Node): Node {
  const brackets = like.kind === "apply" ? like.style?.grouped : undefined;
  if (!brackets || node.kind !== "apply" || node.style?.grouped) return node;
  return { ...node, style: { ...node.style, grouped: brackets } };
}
