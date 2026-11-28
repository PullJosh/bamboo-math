import type { LocatedNode } from "@math-libraries/strands";
import type { SemanticStyle } from "../../semantic-style.js";
import { definePlugin } from "../../plugin.js";
import { bracketPairs } from "../../view.js";

// The `bracketDepth` plugin (ADR 0035): a styler that tags brackets with how
// deeply they're nested, for rainbow brackets. Its stylesheet,
// `dom/bracket-depth.css`, colors them. It's in `defaults()` turned off:
// `defaults({ bracketDepth: true })` turns it on.

/**
 * AI-GENERATED DESCRIPTION: The plugin that tags each bracket with how deeply
 * it's nested, so a stylesheet can color brackets by depth.
 *
 * Each bracket bead gets `data-math-depth="<n>"`, where the outermost pair is
 * 1 and the count runs through the whole contents, slots included. In
 * `((a)+(b))` the outer pair is at depth 1 and both inner pairs at depth 2;
 * `((x))` has pairs at depths 1 and 2. Only brackets the grammar pairs up are
 * tagged, so an unmatched bracket gets nothing.
 *
 * `defaults()` includes it turned off; turn it on with
 * `defaults({ bracketDepth: true })`. The colors come from
 * `@math-libraries/input/dom/bracket-depth.css`, which `defaults.css`
 * includes.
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
