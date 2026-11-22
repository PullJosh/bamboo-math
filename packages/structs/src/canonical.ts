import type { Apply, Node, Rational } from "./node.js";
import { isNegative } from "./rational.js";

// The two rules of structs ADR 0001's canonical shapes, as tests on a node.
// The builders follow them, `validate` reports a node that doesn't, and
// `canonicalShape` puts one right.

/** A sum not in brackets, which a sum spreads among its own terms. */
export const isUngroupedSum = (node: Node): node is Apply<"add"> =>
  node.kind === "apply" && node.operator === "add" && !node.style?.grouped;

/** A rational a minus folds into: one that isn't negative already. */
export const foldsMinus = (node: Node): node is Rational =>
  node.kind === "rational" && !isNegative(node);
