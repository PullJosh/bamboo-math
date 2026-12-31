import type { Node } from "@bamboo-math/structs";
import { negated, powerNode, product } from "../output.js";
import { isSum, smallExponent } from "../polynomial.js";
import { rewriteBottomUp, type OperationOptions } from "../walk.js";
import { factoringMethods } from "./methods.js";
import type { FactoringMethod, FactoringSettings } from "./shared.js";

// Factoring completely: a method factors a polynomial, and each sum in what
// it gives is factored again, until no method applies to any of them. The
// result is one flat product: `2(x - 3)(x + 3)`, not `2((x - 3)(x + 3))`.

/** Options for {@link factor}. */
export interface FactorOptions extends OperationOptions, FactoringSettings {}

interface Factored {
  readonly negative: boolean;
  readonly factors: readonly { node: Node; exponent: number }[];
}

/**
 * A method's result read as a sign and factors, each to a power. A power of
 * a sum is that sum to the power, so its factors can be raised in turn.
 */
function factorsOf(node: Node): Factored {
  if (node.kind === "apply") {
    if (node.operator === "negate") {
      const inner = factorsOf(node.args[0]!);
      return { ...inner, negative: !inner.negative };
    }
    if (node.operator === "multiply") {
      const parts = node.args.map(factorsOf);
      return {
        negative: parts.filter((p) => p.negative).length % 2 === 1,
        factors: parts.flatMap((p) => p.factors),
      };
    }
    const exponent =
      node.operator === "power" ? smallExponent(node.args[1]!) : undefined;
    if (exponent !== undefined && exponent > 0 && isSum(node.args[0]!)) {
      return { negative: false, factors: [{ node: node.args[0]!, exponent }] };
    }
  }
  return { negative: false, factors: [{ node, exponent: 1 }] };
}

/** `polynomial` factored completely, or undefined if no method applies to it. */
function factorCompletely(
  polynomial: Node,
  methods: readonly FactoringMethod[],
  settings: FactoringSettings,
  depth = 0,
): Node | undefined {
  if (depth > 32) throw new Error("Factoring did not finish");
  let once: Node | undefined;
  for (const method of methods) {
    once = method(polynomial, settings);
    if (once) break;
  }
  if (!once) return undefined;
  const top = factorsOf(once);
  let negative = top.negative;
  let further = false;
  const flat = top.factors.flatMap((f) => {
    const done = isSum(f.node)
      ? factorCompletely(f.node, methods, settings, depth + 1)
      : undefined;
    if (!done) return [f];
    further = true;
    const inner = factorsOf(done);
    if (inner.negative && f.exponent % 2 === 1) negative = !negative;
    return inner.factors.map((g) => ({
      node: g.node,
      exponent: g.exponent * f.exponent,
    }));
  });
  // A result no factor of which factors further is kept as the method wrote it.
  if (!further) return once;
  const node = product(flat.map((f) => powerNode(f.node, f.exponent)));
  return negative ? negated(node) : node;
}

/**
 * Factors an expression completely, so `2x² − 18` becomes `2(x − 3)(x + 3)`.
 * It's the opposite of {@link expand}.
 *
 * It uses the methods taught in algebra class, in the usual order: first the
 * greatest common factor, then patterns such as a difference of squares, then
 * trinomials, then grouping. It keeps going until none of the factors can be
 * factored any further.
 *
 * Only factors with whole numbers and fractions are found. `x² − 2` stays as it
 * is, because factoring it would need `√2`. So does `x² + 1`, which has no real
 * factors at all.
 *
 * A factor that appears twice is written twice instead of as a power, so
 * `x³ − x² − x + 1` becomes `(x − 1)(x − 1)(x + 1)`.
 *
 * @param node - The expression to factor, as a struct (an object that describes
 *   what math means). Every sum in it is factored, so an equation such as
 *   `x² + 5x + 6 = 0` becomes `(x + 2)(x + 3) = 0`.
 * @param options - Settings for how common factors are taken out, or for
 *   factoring only one part. Usually left out.
 * @returns A new struct, or the same object you passed in if nothing could be
 *   factored.
 *
 * @example
 * ```ts
 * import { factor } from "@bamboo-math/compute";
 * import { multiply, power, subtract } from "@bamboo-math/structs";
 *
 * // 2x² − 18
 * factor(subtract(multiply(2, power("x", 2)), 18)); // → 2(x − 3)(x + 3)
 * ```
 */
export function factor(node: Node, options: FactorOptions = {}): Node {
  return factorUsing(factoringMethods, node, options);
}

/**
 * `factor` with its own list of methods, tried in
 * order. Kept out of the entry: apps factor with the built-in methods, and
 * tests use this to check one method at a time.
 */
export function factorUsing(
  methods: readonly FactoringMethod[],
  node: Node,
  options: FactorOptions = {},
): Node {
  const settings: FactoringSettings = {
    negativeGcf: options.negativeGcf,
    rationalGcf: options.rationalGcf,
  };
  return rewriteBottomUp(
    node,
    (n) => (isSum(n) && factorCompletely(n, methods, settings)) || n,
    options.at,
  );
}
