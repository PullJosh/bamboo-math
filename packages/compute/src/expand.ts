import type { Node, Rational } from "@bamboo-math/structs";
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

/** Options for {@link expand}. */
export interface ExpandOptions extends OperationOptions {
  /**
   * Whether to tidy the result by combining like terms and putting the highest
   * powers first. Set it to `false` to keep every product, in the order
   * multiplying out gives them. For example, `(x + 2)(x − 3)` then gives
   * `x² − 3x + 2x − 6`, which is useful for showing the steps.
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
 * Multiplies out the brackets in an expression, so `(x + 2)(x − 3)` becomes
 * `x² − x − 6`. It's the opposite of {@link factor}.
 *
 * It multiplies out products of sums, whole-number powers of sums such as
 * `(x + 1)³`, and minus signs in front of sums. Like terms are then combined
 * across the whole expression, so `x + 2(x + 1)` becomes `3x + 2`.
 *
 * Some parts can't be multiplied into the rest, such as `sin(…)` or a division
 * by something other than a number. Each of those stays in one piece, and any
 * brackets inside it are multiplied out separately. For example, `(x + 1)²/y`
 * becomes `(x² + 2x + 1)/y`.
 *
 * An expression with no brackets to multiply out is left alone, even if it has
 * like terms. Use {@link combineLikeTerms} for those.
 *
 * @param node - The expression to expand, as a struct (an object that describes
 *   what math means). An equation has both of its sides expanded.
 * @param options - Lets you keep the like terms separate, or expand only one
 *   part. Usually left out.
 * @returns A new struct, or the same object you passed in if there was nothing
 *   to multiply out.
 *
 * @example
 * ```ts
 * import { expand } from "@bamboo-math/compute";
 * import { add, multiply, subtract } from "@bamboo-math/structs";
 *
 * // (x + 2)(x − 3)
 * expand(multiply(add("x", 2), subtract("x", 3))); // → x² − x − 6
 * ```
 */
export function expand(node: Node, options: ExpandOptions = {}): Node {
  const combine = options.combine !== false;
  return within(node, options.at, (target) => expandIn(target, combine));
}
