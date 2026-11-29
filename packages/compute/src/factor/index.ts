import type { Node } from "@math-libraries/structs";
import { negated, powerNode, product } from "../output.js";
import { isSum, smallExponent } from "../polynomial.js";
import { rewriteBottomUp, type OperationOptions } from "../walk.js";
import { factoringMethods } from "./methods.js";
import type { FactoringMethod, FactoringSettings } from "./shared.js";

// Factoring completely: a method factors a polynomial, and each sum in what
// it gives is factored again, until no method applies to any of them. The
// result is one flat product: `2(x - 3)(x + 3)`, not `2((x - 3)(x + 3))`.

/** AI-GENERATED DESCRIPTION: Options for {@link factor}. */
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
 * AI-GENERATED DESCRIPTION: Factors every sum in an expression completely, as
 * in `2x² − 18 → 2(x − 3)(x + 3)`.
 *
 * Each sum is factored by the first of the built-in methods that applies,
 * tried in textbook order: the greatest common factor first, then the
 * two-term patterns, then trinomials, then grouping. Each sum in what that
 * gives is factored again, until no method applies to any factor. The
 * factors come out as one flat product. A factor that turns up twice is
 * written twice rather than as a power, so `x³ − x² − x + 1` factors to
 * `(x − 1)(x − 1)(x + 1)`.
 *
 * The built-in methods factor over the rationals only. A sum no method
 * applies to, such as `x² + 1` or `x² − 2`, is returned as the same node.
 *
 * @example
 * ```ts
 * import { factor } from "@math-libraries/compute";
 * import { multiply, power, subtract } from "@math-libraries/structs";
 *
 * factor(subtract(multiply(2, power("x", 2)), 18)); // → 2(x − 3)(x + 3)
 * ```
 */
export function factor(node: Node, options: FactorOptions = {}): Node {
  return factorUsing(factoringMethods, node, options);
}

/**
 * AI-GENERATED DESCRIPTION: `factor` with its own list of methods, tried in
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
