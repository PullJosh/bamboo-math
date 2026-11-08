import type { Node, Rational } from "@math-libraries/structs";
import { polynomialNode } from "./output.js";
import {
  isPolynomialOperation,
  isRational,
  isSum,
  polynomialOf,
  smallExponent,
} from "./polynomial.js";
import { mapChildren, within, type OperationOptions } from "./walk.js";

// Expanding: multiplying out products and powers of sums. A polynomial
// expression, the largest stretch of a tree built by `+`, `−`, `·`, whole
// powers and division by a number, is multiplied out as a whole once anything
// in it needs multiplying out. Atoms inside it, such as `sin(…)` or a quotient,
// are expanded inside on their own.

export interface ExpandOptions extends OperationOptions {
  /**
   * Combine like terms and put the terms in descending degree, as in "expand
   * and simplify". Defaults to true. Without it, every partial product is
   * kept, in the order multiplying out gives them.
   */
  readonly combine?: boolean;
}

/** `node` with `transform` applied to the atoms of the polynomial expression it starts. */
function mapAtoms(node: Node, transform: (atom: Node) => Node): Node {
  return mapChildren(node, (child) =>
    isPolynomialOperation(child)
      ? mapAtoms(child, transform)
      : transform(child),
  );
}

/** Whether a polynomial expression has a product, power, or negation of a sum to multiply out. */
function needsExpanding(node: Node): boolean {
  if (!isPolynomialOperation(node)) return false;
  const [a, b] = node.args as [Node, Node | undefined];
  switch (node.operator) {
    case "multiply":
      if (node.args.some(isSum)) return true;
      break;
    case "negate":
      if (isSum(a)) return true;
      break;
    case "subtract":
      if (isSum(b!) && b.style?.grouped) return true;
      break;
    case "power":
      if (isSum(a) && smallExponent(b!)! >= 2) return true;
      break;
  }
  return node.args.some(needsExpanding);
}

/** The numbers written in a polynomial expression, for carrying their notation. */
function numbersIn(node: Node): Rational[] {
  if (isRational(node)) return [node];
  return isPolynomialOperation(node) ? node.args.flatMap(numbersIn) : [];
}

function expandIn(node: Node, combine: boolean): Node {
  if (!isPolynomialOperation(node)) {
    return mapChildren(node, (child) => expandIn(child, combine));
  }
  const inner = mapAtoms(node, (atom) => expandIn(atom, combine));
  if (!needsExpanding(inner)) return inner;
  return polynomialNode(polynomialOf(inner, { combine }), {
    like: numbersIn(inner),
  });
}

/**
 * Multiplies out products and powers of sums: `(x + 2)(x - 3) → x² - x - 6`.
 * The whole polynomial expression around one is multiplied out, so
 * `x + 2(x + 1)` becomes `3x + 2`.
 */
export function expand(node: Node, options: ExpandOptions = {}): Node {
  const combine = options.combine !== false;
  return within(node, options.at, (target) => expandIn(target, combine));
}
