import {
  divide,
  eq,
  integer,
  multiply,
  negate,
  power,
  type Node,
  type Rational,
} from "@math-libraries/structs";
import { isRational, isWholeSum, termsOf, type Term } from "../polynomial.js";
import * as Q from "../q.js";
import { defineRule } from "../rule.js";
import type { Path } from "../trace.js";
import {
  keepGrouping,
  negated,
  product,
  styledRational,
  sumOf,
  type SignedTerm,
} from "../output.js";

// Arithmetic cleanup: rules that evaluate numbers and drop trivial parts, such
// as `2·3 → 6`, `x·1 → x`, `x + 0 → x`, and `-(-a) → a`.

const isValue = (node: Node, value: bigint) =>
  isRational(node) &&
  node.numerator === String(value) &&
  node.denominator === "1";

const isProduct = (node: Node) =>
  node.kind === "apply" && node.operator === "multiply";

/** Whether a node is written with a leading minus sign. */
export function looksNegative(node: Node): boolean {
  if (isRational(node)) return node.numerator.startsWith("-");
  if (node.kind !== "apply") return false;
  if (node.operator === "negate") return true;
  if (node.operator === "multiply") return looksNegative(node.args[0]!);
  return false;
}

const argPaths = (indices: readonly number[]): Path[] =>
  indices.map((i) => ["args", i]);

/** Indices of a product's arguments that pass a test. */
const indicesWhere = (node: Node, test: (arg: Node) => boolean): number[] =>
  node.kind === "apply"
    ? node.args.flatMap((arg, i) => (test(arg) ? [i] : []))
    : [];

export const multiplyByZero = defineRule({
  id: "arithmetic.multiplyByZero",
  validity: "valid",
  match(node) {
    if (!isProduct(node)) return undefined;
    const zeros = indicesWhere(node, (arg) => isValue(arg, 0n));
    return zeros.length > 0 ? { zero: zeros[0]! } : undefined;
  },
  rewrite(_node, { zero }) {
    return {
      result: integer(0),
      highlights: [{ before: argPaths([zero]), after: [[]] }],
    };
  },
  describe: () => ["Anything times 0 is 0"],
});

export const multiplyNumbers = defineRule({
  id: "arithmetic.multiply",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "multiply") return undefined;
    const numbers = node.args.filter(isRational);
    if (numbers.length < 2) return undefined;
    const value = numbers.map(Q.qOf).reduce(Q.mul, Q.ONE);
    return { numbers, product: styledRational(value, numbers) };
  },
  rewrite(node, { product: value }) {
    if (node.kind !== "apply") throw new TypeError("Expected a product");
    const indices = indicesWhere(node, isRational);
    const first = indices[0]!;
    const args = node.args.flatMap((arg, i) =>
      i === first ? [value] : indices.includes(i) ? [] : [arg],
    );
    const result = args.length === 1 ? args[0]! : { ...node, args };
    return {
      result,
      highlights: [
        {
          before: argPaths(indices),
          after: [args.length === 1 ? [] : ["args", first]],
        },
      ],
    };
  },
  describe: ({ numbers, product: value }) => [
    "Multiply the numbers: ",
    { math: eq(multiply.times(...numbers), value) },
  ],
});

export const multiplyByOne = defineRule({
  id: "arithmetic.multiplyByOne",
  validity: "valid",
  match(node) {
    if (!isProduct(node)) return undefined;
    const ones = indicesWhere(node, (arg) => isValue(arg, 1n));
    return ones.length > 0 ? { ones } : undefined;
  },
  rewrite(node, { ones }) {
    if (node.kind !== "apply") throw new TypeError("Expected a product");
    const args = node.args.filter((_, i) => !ones.includes(i));
    return {
      result:
        args.length === 0
          ? integer(1)
          : args.length === 1
            ? args[0]!
            : { ...node, args },
      highlights: [{ before: argPaths(ones), after: [] }],
    };
  },
  describe: () => ["Multiplying by 1 changes nothing"],
});

export const multiplyByNegativeOne = defineRule({
  id: "arithmetic.multiplyByNegativeOne",
  validity: "valid",
  match(node) {
    if (!isProduct(node) || node.kind !== "apply" || node.args.length < 2)
      return undefined;
    const index = node.args.findIndex((arg) => isValue(arg, -1n));
    return index >= 0 ? { index } : undefined;
  },
  rewrite(node, { index }) {
    if (node.kind !== "apply") throw new TypeError("Expected a product");
    const rest = node.args.filter((_, i) => i !== index);
    return {
      result: negated(product(rest, node.style?.multiplication)),
      highlights: [{ before: argPaths([index]), after: [] }],
    };
  },
  describe: () => ["Multiplying by -1 gives the opposite"],
});

export const divideNumbers = defineRule({
  id: "arithmetic.divide",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "divide") return undefined;
    const [a, b] = node.args;
    if (!isRational(a!) || !isRational(b!) || isValue(b, 0n)) return undefined;
    return {
      dividend: a,
      divisor: b,
      quotient: styledRational(Q.div(Q.qOf(a), Q.qOf(b)), [a, b]),
    };
  },
  rewrite: (_node, { quotient }) => ({
    result: quotient,
    highlights: [{ before: [[]], after: [[]] }],
  }),
  describe: ({ dividend, divisor, quotient }) => [
    "Divide the numbers: ",
    { math: eq(divide.obelus(dividend, divisor), quotient) },
  ],
});

export const evaluatePower = defineRule({
  id: "arithmetic.power",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "power") return undefined;
    const [base, exponent] = node.args;
    if (!isRational(base!) || !isRational(exponent!)) return undefined;
    const value = Q.qOf(exponent);
    if (!Q.isInteger(value) || value.n > 64n || value.n < -64n)
      return undefined;
    const e = Number(value.n);
    // 0^0 and 0 to a negative power have no value.
    if (e <= 0 && isValue(base, 0n)) return undefined;
    return {
      base,
      exponent: e,
      value: styledRational(Q.pow(Q.qOf(base), e), [base]),
    };
  },
  rewrite: (_node, { value }) => ({
    result: value,
    highlights: [{ before: [[]], after: [[]] }],
  }),
  describe: ({ base, exponent, value }) => [
    "Evaluate the power: ",
    { math: eq(power(base, integer(exponent)), value) },
  ],
});

export const exponentOne = defineRule({
  id: "arithmetic.exponentOne",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "power") return undefined;
    return isValue(node.args[1]!, 1n) ? {} : undefined;
  },
  rewrite: (node) => ({
    result: (node as { args: readonly Node[] }).args[0]!,
    highlights: [{ before: [["args", 0]], after: [[]] }],
  }),
  describe: () => ["A power of 1 leaves the base unchanged"],
});

export const exponentZero = defineRule({
  id: "arithmetic.exponentZero",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "power") return undefined;
    const [base, exponent] = node.args;
    return isValue(exponent!, 0n) && !isValue(base!, 0n) ? {} : undefined;
  },
  rewrite: () => ({
    result: integer(1),
    highlights: [{ before: [[]], after: [[]] }],
  }),
  describe: () => ["Anything except 0 to the power 0 is 1"],
});

export const doubleNegation = defineRule({
  id: "arithmetic.doubleNegation",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "negate") return undefined;
    const inner = node.args[0]!;
    if (inner.kind === "apply" && inner.operator === "negate")
      return { value: inner.args[0]! };
    if (isRational(inner) && inner.numerator.startsWith("-"))
      return { value: negated(inner) };
    return undefined;
  },
  rewrite: (_node, { value }) => ({
    result: value,
    highlights: [{ before: [[]], after: [[]] }],
  }),
  describe: ({ value }) => [
    "The opposite of an opposite is the number itself: ",
    { math: eq(negate(negated(value)), value) },
  ],
});

// Sum rules work on a whole sum (see `isWholeSum`) and rebuild it from its
// terms, keeping each untouched term's node.

const signedValue = (term: Term): Q.Q => {
  const value = Q.qOf(term.node as Rational);
  return term.negative ? Q.neg(value) : value;
};

/** A sum rebuilt from its terms, with grouping kept from the original. */
function rebuild(
  node: Node,
  terms: readonly SignedTerm[],
): { node: Node; paths: Path[] } {
  const sum = sumOf(terms);
  return { node: keepGrouping(sum.node, node), paths: sum.paths };
}

export const addNumbers = defineRule({
  id: "arithmetic.add",
  validity: "valid",
  match(node, context) {
    if (!isWholeSum(node, context)) return undefined;
    const numbers = termsOf(node).filter((t) => isRational(t.node));
    if (numbers.length < 2) return undefined;
    const value = numbers.map(signedValue).reduce(Q.add, Q.ZERO);
    const sources = numbers.map((t) => t.node as Rational);
    return {
      sum: sumOf(numbers).node,
      total: styledRational(value, sources),
    };
  },
  rewrite(node, { total }) {
    const terms = termsOf(node);
    const numbers = terms.filter((t) => isRational(t.node));
    const first = terms.indexOf(numbers[0]!);
    const negative = looksNegative(total);
    const kept = terms.flatMap((t, i): SignedTerm[] =>
      i === first
        ? [{ node: negative ? negated(total) : total, negative }]
        : isRational(t.node)
          ? []
          : [t],
    );
    const sum = rebuild(node, kept);
    const position = terms
      .slice(0, first)
      .filter((t) => !isRational(t.node)).length;
    return {
      result: sum.node,
      highlights: [
        { before: numbers.map((t) => t.path), after: [sum.paths[position]!] },
      ],
    };
  },
  describe: ({ sum, total }) => ["Add the numbers: ", { math: eq(sum, total) }],
});

export const addZero = defineRule({
  id: "arithmetic.addZero",
  validity: "valid",
  match(node, context) {
    if (!isWholeSum(node, context)) return undefined;
    const terms = termsOf(node);
    const zeros = terms.filter((t) => isValue(t.node, 0n));
    return zeros.length > 0 && zeros.length < terms.length ? {} : undefined;
  },
  rewrite(node) {
    const terms = termsOf(node);
    return {
      result: rebuild(
        node,
        terms.filter((t) => !isValue(t.node, 0n)),
      ).node,
      highlights: [
        {
          before: terms.filter((t) => isValue(t.node, 0n)).map((t) => t.path),
          after: [],
        },
      ],
    };
  },
  describe: () => ["Adding or subtracting 0 changes nothing"],
});

/** Rewrites the terms of a sum that `test` picks as their opposites with the sign flipped. */
function flipSigns(node: Node, test: (term: Term, index: number) => boolean) {
  const terms = termsOf(node);
  const flipped = terms.map((t, i) => test(t, i));
  const sum = rebuild(
    node,
    terms.map((t, i) =>
      flipped[i] ? { node: negated(t.node), negative: !t.negative } : t,
    ),
  );
  return {
    result: sum.node,
    highlights: terms.flatMap((t, i) =>
      flipped[i] ? [{ before: [t.path], after: [sum.paths[i]!] }] : [],
    ),
  };
}

const addsNegative = (t: Term, i: number) =>
  i > 0 && !t.negative && looksNegative(t.node);
const subtractsNegative = (t: Term) => t.negative && looksNegative(t.node);

export const addNegative = defineRule({
  id: "arithmetic.addNegative",
  validity: "valid",
  match(node, context) {
    if (!isWholeSum(node, context)) return undefined;
    return termsOf(node).some(addsNegative) ? {} : undefined;
  },
  rewrite: (node) => flipSigns(node, addsNegative),
  describe: () => ["Adding a negative is subtracting"],
});

export const subtractNegative = defineRule({
  id: "arithmetic.subtractNegative",
  validity: "valid",
  match(node, context) {
    if (!isWholeSum(node, context)) return undefined;
    return termsOf(node).some(subtractsNegative) ? {} : undefined;
  },
  rewrite: (node) => flipSigns(node, subtractsNegative),
  describe: () => ["Subtracting a negative is adding"],
});

/** Rules that rewrite a single term in place, leaving any sum around it as it was. */
export const termRules = [
  multiplyByZero,
  multiplyNumbers,
  multiplyByOne,
  multiplyByNegativeOne,
  divideNumbers,
  evaluatePower,
  exponentOne,
  exponentZero,
  doubleNegation,
] as const;

/** Rules that rebuild a whole sum, so its terms may move. */
export const sumRules = [
  addZero,
  addNumbers,
  addNegative,
  subtractNegative,
] as const;

/** Every arithmetic rule, in the order they are tried at a node. */
export const arithmeticRules = [...termRules, ...sumRules] as const;
