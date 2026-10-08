import {
  apply,
  eq,
  equals,
  integer,
  power,
  type Node,
} from "@math-libraries/structs";
import { applyRule, applyUntilDone } from "../engine.js";
import {
  isSum,
  monomialOf,
  smallExponent,
  termsOf,
  type Term,
} from "../polynomial.js";
import { defineRule } from "../rule.js";
import type { Path } from "../trace.js";
import { asFactor, monomialNode, multiplicationOf, sumOf } from "../output.js";
import { termRules } from "./arithmetic.js";

// Expanding: multiplying out products and powers of sums.

export const expandPower = defineRule({
  id: "expand.power",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "power") return undefined;
    const [base, exponent] = node.args;
    const n = smallExponent(exponent!);
    if (!isSum(base!) || n === undefined || n < 2) return undefined;
    return { base: asFactor(base), exponent: n };
  },
  rewrite: (_node, { base, exponent }) => ({
    result: apply("multiply", Array(exponent).fill(base), {
      multiplication: "implicit",
    }),
    highlights: [
      {
        before: [["args", 0]],
        after: [...Array(exponent).keys()].map((i) => ["args", i]),
      },
    ],
  }),
  describe: ({ base, exponent }) => [
    "Write the power as a product: ",
    { math: power(base, integer(exponent)) },
    ` is ${exponent} factors of `,
    { math: base },
  ],
});

export const expandNegation = defineRule({
  id: "expand.negation",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply") return undefined;
    if (node.operator === "negate" && isSum(node.args[0]!))
      return { sum: node.args[0]! };
    if (
      node.operator === "subtract" &&
      isSum(node.args[1]!) &&
      node.args[1].style?.grouped
    ) {
      return { sum: node.args[1] };
    }
    return undefined;
  },
  rewrite(node) {
    if (node.kind !== "apply")
      throw new TypeError("Expected a negation or difference");
    const negatedSum =
      node.operator === "negate" ? node.args[0]! : node.args[1]!;
    const inner = termsOf(negatedSum).map((t) => ({
      ...t,
      negative: !t.negative,
      path: [
        ...(node.operator === "negate" ? ["args", 0] : ["args", 1]),
        ...t.path,
      ],
    }));
    const outer: Term[] =
      node.operator === "negate"
        ? []
        : [{ node: node.args[0]!, negative: false, path: ["args", 0] }];
    const terms = [...outer, ...inner];
    const sum = sumOf(terms);
    return {
      result: sum.node,
      highlights: inner.map((t) => ({
        before: [t.path],
        after: [sum.paths[terms.indexOf(t)]!],
      })),
    };
  },
  describe: ({ sum }) => ["Distribute the minus sign over ", { math: sum }],
});

/**
 * The two neighboring factors of a product to multiply out next: the first
 * pair with a sum in it. Multiplying two at a time, with like terms combined
 * in between, keeps `(x + 1)¹⁰` to a few hundred steps instead of 2¹⁰
 * partial products at once.
 */
function pairOf(node: Node): number | undefined {
  if (node.kind !== "apply" || node.operator !== "multiply") return undefined;
  const i = node.args.findIndex(
    (arg, j) =>
      j + 1 < node.args.length && (isSum(arg) || isSum(node.args[j + 1]!)),
  );
  return i < 0 ? undefined : i;
}

/** The terms of a factor, with paths from the product. */
function factorTerms(factor: Node, index: number): Term[] {
  return isSum(factor)
    ? termsOf(factor).map((t) => ({ ...t, path: ["args", index, ...t.path] }))
    : [{ node: factor, negative: false, path: ["args", index] }];
}

/**
 * Multiplying out the pair `pairOf` picks: the product of each term of one
 * by each term of the other. Returns the new product (or the sum, when the
 * pair was the whole product), the path of that sum in it, and which terms
 * each partial product came from.
 */
function multiplyPair(node: Node) {
  const i = pairOf(node)!;
  const product = node as Extract<Node, { kind: "apply" }>;
  // Implicit multiplication would run numbers together (`2·3` as `23`).
  const written = multiplicationOf(node);
  const multiplication = written && written !== "implicit" ? written : "dot";
  const pairs = factorTerms(product.args[i]!, i).flatMap((a) =>
    factorTerms(product.args[i + 1]!, i + 1).map((b) => [a, b] as const),
  );
  const sum = sumOf(
    pairs.map(([a, b]) => ({
      node: apply("multiply", [asFactor(a.node), asFactor(b.node)], {
        multiplication,
      }),
      negative: a.negative !== b.negative,
    })),
  );
  const whole = product.args.length === 2;
  const result: Node = whole
    ? sum.node
    : {
        ...product,
        args: [
          ...product.args.slice(0, i),
          asFactor(sum.node),
          ...product.args.slice(i + 2),
        ],
      };
  const sumPath: Path = whole ? [] : ["args", i];
  return { i, pairs, sum, result, sumPath };
}

export const multiplyOut = defineRule({
  id: "expand.partialProducts",
  validity: "valid",
  match: (node) => (pairOf(node) !== undefined ? {} : undefined),
  rewrite(node) {
    const { pairs, sum, result, sumPath } = multiplyPair(node);
    return {
      result,
      highlights: pairs.map(([a, b], k) => ({
        before: [a.path, b.path],
        after: [[...sumPath, ...sum.paths[k]!]],
      })),
    };
  },
  describe: () => ["Multiply each term by each term"],
});

export const multiplyMonomialsRule = defineRule({
  id: "monomial.multiply",
  validity: "valid",
  match(node) {
    const isProduct = node.kind === "apply" && node.operator === "multiply";
    const isPower = node.kind === "apply" && node.operator === "power";
    if (!isProduct && !isPower) return undefined;
    if (node.args.some(isSum) || node.args.every((a) => a.kind === "rational"))
      return undefined;
    const simplified = monomialNode(monomialOf(node));
    // A product written with dots or crosses becomes implicit: `x · y` is `xy`.
    const restyled =
      isProduct && multiplicationOf(node) !== multiplicationOf(simplified);
    return equals(simplified, node) && !restyled
      ? undefined
      : { product: node, simplified };
  },
  rewrite: (_node, { simplified }) => ({
    result: simplified,
    highlights: [{ before: [[]], after: [[]] }],
  }),
  describe: ({ product, simplified }) => [
    "Multiply: ",
    { math: eq(product, simplified) },
  ],
});

/**
 * The rules that tidy each partial product after distributing. They rewrite
 * terms in place, so each partial product keeps its position and the
 * distribution's highlights stay true. Rules that rebuild the sum, such as
 * turning `- (-2)` into `+ 2`, run afterward as steps of their own.
 */
const productCleanup = [...termRules, multiplyMonomialsRule];

export const distribute = defineRule({
  id: "expand.distribute",
  validity: "valid",
  match(node) {
    const i = pairOf(node);
    if (i === undefined || node.kind !== "apply") return undefined;
    return { factors: [asFactor(node.args[i]!), asFactor(node.args[i + 1]!)] };
  },
  rewrite(node) {
    const multiplied = applyRule(node, multiplyOut, { at: [] });
    const tidied = applyUntilDone(multiplied.result, productCleanup, {
      within: multiplyPair(node).sumPath,
    });
    return {
      result: tidied.result,
      highlights: multiplied.steps[0]!.highlights,
      substeps: [...multiplied.steps, ...tidied.steps],
    };
  },
  describe: ({ factors }) => [
    "Distribute: multiply out ",
    { math: apply("multiply", factors, { multiplication: "implicit" }) },
  ],
});

export const expandRules = [expandPower, expandNegation, distribute] as const;
