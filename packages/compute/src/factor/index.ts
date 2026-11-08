import type { Node } from "@math-libraries/structs";
import { negated, powerNode, product } from "../output.js";
import { isSum, smallExponent } from "../polynomial.js";
import { rewriteBottomUp, type OperationOptions } from "../walk.js";
import { factoringMethods } from "./methods.js";
import type { FactoringMethod, FactoringSettings } from "./shared.js";

// Factoring completely: a method factors a polynomial, and each sum in what
// it gives is factored again, until no method applies to any of them. The
// result is one flat product: `2(x - 3)(x + 3)`, not `2((x - 3)(x + 3))`.

export interface FactorOptions extends OperationOptions, FactoringSettings {
  /**
   * The methods to try on each polynomial, in order. Defaults to the built-in
   * methods in textbook order (`factoringMethods`). Custom methods may be
   * included.
   */
  readonly methods?: readonly FactoringMethod[];
}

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
 * Factors every polynomial completely over the integers, in textbook order:
 * GCF first, then special patterns and trinomials, repeated on each new
 * factor. Something already prime comes back as the same node.
 */
export function factor(node: Node, options: FactorOptions = {}): Node {
  const methods = options.methods ?? factoringMethods;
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
