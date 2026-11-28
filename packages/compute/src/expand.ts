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

/** AI-GENERATED DESCRIPTION: Options for {@link expand}. */
export interface ExpandOptions extends OperationOptions {
  /**
   * AI-GENERATED DESCRIPTION: Whether to combine like terms and put the terms
   * in descending degree afterwards, as "expand and simplify" asks. When
   * false, every partial product is kept, in the order multiplying out gives
   * them.
   *
   * @defaultValue `true`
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
 * AI-GENERATED DESCRIPTION: Multiplies out products, whole powers and
 * negations of sums, as in `(x + 2)(x − 3) → x² − x − 6`.
 *
 * Once anything in a polynomial expression needs multiplying out, the whole
 * expression is rewritten as one polynomial, so `x + 2(x + 1)` becomes
 * `3x + 2`. Anything the polynomial can't hold, such as `sin(…)` or a
 * division by something other than a number, is kept as one piece and
 * expanded inside on its own. A polynomial expression with nothing to
 * multiply out is returned as it is.
 *
 * @example
 * ```ts
 * import { expand } from "@math-libraries/compute";
 * import { add, multiply, subtract } from "@math-libraries/structs";
 *
 * expand(multiply(add("x", 2), subtract("x", 3))); // → x² − x − 6
 * ```
 */
export function expand(node: Node, options: ExpandOptions = {}): Node {
  const combine = options.combine !== false;
  return within(node, options.at, (target) => expandIn(target, combine));
}
