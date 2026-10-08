import { eq, type Node, type SymbolNode } from "@math-libraries/structs";
import {
  isWholeSum,
  keyOf,
  monomial,
  signedMonomial,
  termsOf,
  type Monomial,
  type Term,
} from "../polynomial.js";
import { defineRule } from "../rule.js";
import {
  asFactor,
  keepGrouping,
  monomialTerm,
  powerNode,
  product,
  sumOf,
  type SignedTerm,
} from "../output.js";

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
function collectedTerm(group: PowerGroup, variable: SymbolNode): SignedTerm {
  const coefficient = sumOf(
    group.coefficients.map((c, i) =>
      monomialTerm(c, { like: [group.terms[i]!.node] }),
    ),
  ).node;
  return {
    node: product([asFactor(coefficient), powerNode(variable, group.exponent)]),
    negative: false,
  };
}

export const collectRule = defineRule({
  id: "collect.variable",
  validity: "valid",
  match(node, context) {
    const variable = context.settings?.variable;
    if (!variable || !isWholeSum(node, context)) return undefined;
    const groups = powerGroups(node, variable).filter(collectable);
    if (groups.length === 0) return undefined;
    return {
      variable: variable as SymbolNode,
      groups: groups.map((g) => ({
        terms: sumOf(g.terms).node,
        collected: collectedTerm(g, variable).node,
      })),
    };
  },
  rewrite(node, { variable }) {
    // Highest power first; terms without the variable go last, in their order.
    const groups = powerGroups(node, variable).sort(
      (a, b) => b.exponent - a.exponent,
    );
    const entries = groups.flatMap(
      (g): { group?: PowerGroup; term: SignedTerm }[] =>
        collectable(g)
          ? [{ group: g, term: collectedTerm(g, variable) }]
          : g.terms.map((t) => ({ term: t })),
    );
    const sum = sumOf(entries.map((e) => e.term));
    return {
      result: keepGrouping(sum.node, node),
      highlights: entries.flatMap((e, i) =>
        e.group
          ? [
              {
                before: e.group.terms.map((t) => t.path),
                after: [sum.paths[i]!],
                role: "collected",
              },
            ]
          : [],
      ),
    };
  },
  describe: ({ variable, groups }) => [
    "Collect by ",
    { math: variable },
    ": ",
    ...groups.flatMap((g, i) => [
      ...(i > 0 ? ["; "] : []),
      { math: eq(g.terms, g.collected) },
    ]),
  ],
});
