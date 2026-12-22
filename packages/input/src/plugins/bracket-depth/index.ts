import { samePath, type BeadPair } from "@bamboo-math/strands";
import type { SemanticStyle } from "../../semantic-style.js";
import { definePlugin } from "../../plugin.js";

// The `bracketDepth` plugin (ADR 0035): a styler that tags brackets with how
// deeply they're nested, for rainbow brackets. Its stylesheet,
// `dom/bracket-depth.css`, colors them. It's in `defaults()` turned off:
// `defaults({ bracketDepth: true })` turns it on.

/**
 * The plugin that tags each bracket with how deeply
 * it's nested, so a stylesheet can color brackets by depth.
 *
 * Each bracket bead gets `data-bamboo-depth="<n>"`, where the outermost pair is
 * 1 and the count runs through the whole contents, slots included. In
 * `((a)+(b))` the outer pair is at depth 1 and both inner pairs at depth 2;
 * `((x))` has pairs at depths 1 and 2. Every pair the parse finds is tagged,
 * even around something unfinished, as in `(1+)`. An unmatched bracket gets
 * nothing.
 *
 * `defaults()` includes it turned off; turn it on with
 * `defaults({ bracketDepth: true })`. The colors come from
 * `@bamboo-math/input/dom/bracket-depth.css`, which `defaults.css`
 * includes.
 */
export const bracketDepth = definePlugin("bracketDepth", () => ({
  semanticStyles: ({ parsed }) => {
    const pairs = parsed?.pairs ?? [];
    return pairs.flatMap((pair): SemanticStyle[] => {
      const { path, open, close } = pair;
      const depth = 1 + pairs.filter((other) => isAround(other, pair)).length;
      return [open, close].map((index) => ({
        at: { path, index },
        attributes: { depth },
      }));
    });
  },
}));

/** Whether one pair is around another, in its strand or in a slot in it. */
function isAround(outer: BeadPair, inner: BeadPair): boolean {
  const depth = outer.path.length;
  if (!samePath(outer.path, inner.path.slice(0, depth))) return false;
  const bead = inner.path[depth]?.bead ?? inner.open;
  return outer.open < bead && bead < outer.close;
}
