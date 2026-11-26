import type { LocatedNode } from "@math-libraries/strands";
import type { SemanticStyle } from "../../semantic-style.js";
import { definePlugin } from "../../plugin.js";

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
      const [open, close] = n.brackets.runs;
      if (open === undefined || close === undefined) return [];
      const around = pairsAround(n);
      const pairs = open.end.gap - open.start.gap;
      return Array.from({ length: pairs }, (_, pair): SemanticStyle[] => {
        const attributes = { depth: around + pair + 1 };
        return [
          {
            at: { path: open.start.path, index: open.start.gap + pair },
            attributes,
          },
          {
            at: { path: close.end.path, index: close.end.gap - pair - 1 },
            attributes,
          },
        ];
      }).flat();
    }),
}));

/** How many pairs of brackets are around a node's own. */
function pairsAround(n: LocatedNode): number {
  let pairs = 0;
  for (let up = n.parent; up; up = up.parent) {
    const [open] = up.brackets.runs;
    if (open !== undefined) pairs += open.end.gap - open.start.gap;
  }
  return pairs;
}
