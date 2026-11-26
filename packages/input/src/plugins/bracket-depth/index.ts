import type { LocatedNode } from "@math-libraries/strands";
import type { SemanticStyle } from "../../semantic-style.js";
import { definePlugin } from "../../plugin.js";
import { bracketPairs } from "../../view.js";

// The `bracketDepth` plugin (ADR 0035): a styler that tags brackets with how
// deeply they're nested, for rainbow brackets. Its stylesheet,
// `dom/bracket-depth.css`, colors them. It's in `defaults()` turned off:
// `defaults({ bracketDepth: true })` turns it on.

/**
 * Bracket depth: `data-math-depth="<n>"` on each bracket, counting from 1 at
 * the outermost pair, through every pair around it in the contents as a
 * whole, slots included: in `((a)+(b))`, the outer parens are at depth 1 and
 * both inner pairs at depth 2. A node written in brackets around brackets,
 * as in `((x))`, counts each pair.
 */
export const bracketDepth = definePlugin("bracketDepth", () => ({
  semanticStyles: ({ parsed }) =>
    (parsed?.nodes() ?? []).flatMap((n): SemanticStyle[] => {
      const around = pairsAround(n);
      return bracketPairs(n).flatMap((pair, i) => {
        const attributes = { depth: around + i + 1 };
        return pair.map((at) => ({ at, attributes }));
      });
    }),
}));

/** How many pairs of brackets are around a node's own. */
function pairsAround(n: LocatedNode): number {
  let pairs = 0;
  for (let up = n.parent; up; up = up.parent) {
    pairs += bracketPairs(up).length;
  }
  return pairs;
}
