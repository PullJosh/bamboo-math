import {
  symbol,
  type Node,
  type SymbolNode,
  keyOf,
} from "@bamboo-math/structs";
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
 * Groups the terms of a sum by the powers of one variable. Collecting
 * `ax + bx + c` by `x` gives `(a + b)x + c`.
 *
 * Use it when an expression has several letters and you want to see it as a
 * polynomial in one of them. When the numbers in front are plain numbers, as in
 * `3x + 2x`, {@link combineLikeTerms} is what you want.
 *
 * If a sum has terms to group, it's rewritten with the highest power first and
 * the terms without the variable last. Other sums are left as they are.
 * Brackets aren't multiplied out first, so if the variable is inside some, call
 * {@link expand} before this.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means). Every sum in it is grouped.
 * @param variable - The variable to group by, usually as its name, such as
 *   `"x"`. Every other letter is treated as part of the number in front.
 * @param options - Lets you change only one part of the expression. Usually
 *   left out.
 * @returns A new struct, or the same object you passed in if there was nothing
 *   to group.
 *
 * @example
 * ```ts
 * import { collect } from "@bamboo-math/compute";
 * import { add, multiply } from "@bamboo-math/structs";
 *
 * // ax + bx + c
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
