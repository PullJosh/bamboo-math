import type { Node } from "@math-libraries/structs";
import type { RuleContext } from "../../rule.js";
import { defineRule } from "../../rule.js";
import {
  factoredOut,
  factorSettings,
  gcfOf,
  groupedSum,
  isTrivial,
  nodeOf,
  polynomialTerms,
  quotient,
} from "./shared.js";
import { monomialTerm } from "../../output.js";

// Factoring out the greatest common factor: `6x³ + 9x² → 3x²(2x + 3)`.

function commonFactorOf(node: Node, context: RuleContext) {
  const terms = polynomialTerms(node, context);
  if (!terms) return undefined;
  const settings = factorSettings(context);
  const common = gcfOf(
    terms.map((t) => t.monomial),
    { negative: settings.negativeGcf, rational: settings.rationalGcf },
  );
  return isTrivial(common) ? undefined : { terms, common };
}

export const gcf = defineRule({
  id: "factor.gcf",
  validity: "valid",
  match(node, context) {
    const found = commonFactorOf(node, context);
    return found && { gcf: nodeOf(found.common) };
  },
  rewrite(node, _details, context) {
    const { terms, common } = commonFactorOf(node, context)!;
    const inner = groupedSum(
      terms.map((t) =>
        monomialTerm(quotient(t.monomial, common), { like: [t.term.node] }),
      ),
    );
    const out = factoredOut(common, inner.node, {
      like: terms.map((t) => t.term.node),
    });
    return {
      result: out.node,
      highlights: [
        { before: [], after: out.gcfPaths, role: "gcf" },
        ...terms.map((t, i) => ({
          before: [t.term.path],
          after: [[...out.innerPath, ...inner.paths[i]!]],
        })),
      ],
    };
  },
  describe: ({ gcf: factor }) => [
    "Factor out the greatest common factor, ",
    { math: factor },
  ],
});
