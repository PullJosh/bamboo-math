import type { Node, Product, Summation } from "@bamboo-math/structs";

// What evaluating a sum and a product over an index have in common.

/** A sum or a product over an index, such as `∑_{n=1}^5 n²`. */
export type OverIndex = Summation | Product;

export const isOverIndex = (node: Node): node is OverIndex =>
  node.kind === "summation" || node.kind === "product";

/**
 * The most terms a sum or a product is worked out over, so that a graph of
 * one, which works it out at every point, can't hang.
 */
export const maxIndexTerms = 10_000;

/** How many terms there are between whole bounds: none if `upper` is less. */
export const termCount = (lower: number, upper: number): number =>
  Math.max(0, upper - lower + 1);
