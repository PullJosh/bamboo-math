import {
  symbol,
  type Node,
  type SymbolNode,
  keyOf,
} from "@math-libraries/structs";
import { monomialTerm, powerNode, product, sumOf } from "./output.js";
import {
  isSum,
  monomial,
  signedMonomial,
  termsOf,
  type Monomial,
  type Term,
} from "./polynomial.js";
import { rewriteBottomUp, type OperationOptions } from "./walk.js";

// Collecting by a variable: `ax + bx + c → (a + b)x + c`. Terms are grouped by
// their power of the variable, and every other symbol is part of a coefficient.

interface PowerGroup {
  readonly exponent: number;
  readonly terms: Term[];
  /** Each term's coefficient: the term without the variable. */
  readonly coefficients: Monomial[];
}

function powerGroups(node: Node, variable: SymbolNode): PowerGroup[] {
  const key = keyOf(variable);
  const groups = new Map<number, PowerGroup>();
  for (const term of termsOf(node)) {
    const m = signedMonomial(term);
    const exponent = m.factors.find((f) => f.key === key)?.exponent ?? 0;
    const coefficient = monomial(
      m.coefficient,
      m.factors.filter((f) => f.key !== key),
    );
    const group = groups.get(exponent) ?? {
      exponent,
      terms: [],
      coefficients: [],
    };
    group.terms.push(term);
    group.coefficients.push(coefficient);
    groups.set(exponent, group);
  }
  return [...groups.values()];
}

const collectable = (g: PowerGroup) => g.exponent > 0 && g.terms.length > 1;

/** The collected term for a group: `(a + b)x²`. */
function collectedTerm(group: PowerGroup, variable: SymbolNode): Term {
  const coefficient = sumOf(
    group.coefficients.map((c, i) =>
      monomialTerm(c, { like: [group.terms[i]!.node] }),
    ),
  );
  return {
    node: product([coefficient, powerNode(variable, group.exponent)]),
    negative: false,
  };
}

function collectSum(node: Node, variable: SymbolNode): Node {
  if (!isSum(node)) return node;
  const groups = powerGroups(node, variable);
  if (!groups.some(collectable)) return node;
  // Highest power first; terms without the variable go last, in their order.
  const terms = groups
    .sort((a, b) => b.exponent - a.exponent)
    .flatMap((g) => (collectable(g) ? [collectedTerm(g, variable)] : g.terms));
  return sumOf(terms);
}

/**
 * AI-GENERATED DESCRIPTION: Gathers the terms of each sum that have the same
 * power of `variable` into one term, as in `ax + bx + c → (a + b)x + c`.
 *
 * Every other symbol counts as part of a coefficient. A sum with at least
 * two terms to gather is rewritten with the highest power first and the
 * terms without `variable` last, in the order they were written. Other sums
 * are left alone. Products are not multiplied out first, so call
 * {@link expand} before this when the variable is inside brackets.
 *
 * @param variable - The variable to collect by, as a symbol or its name.
 *
 * @example
 * ```ts
 * import { collect } from "@math-libraries/compute";
 * import { add, multiply } from "@math-libraries/structs";
 *
 * collect(add(multiply("a", "x"), multiply("b", "x"), "c"), "x");
 * // → (a + b)x + c
 * ```
 */
export function collect(
  node: Node,
  variable: SymbolNode | string,
  options: OperationOptions = {},
): Node {
  const v = typeof variable === "string" ? symbol(variable) : variable;
  return rewriteBottomUp(node, (n) => collectSum(n, v), options.at);
}
