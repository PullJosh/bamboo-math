import { samePath, type BeadPair } from "@bamboo-math/strands";
import type { SemanticStyle } from "../../semantic-style.js";
import { definePlugin } from "../../plugin.js";

// The `bracketDepth` plugin (ADR 0035): a styler that tags brackets with how
// deeply they're nested, for rainbow brackets. Its stylesheet,
// `dom/bracket-depth.css`, colors them. It's in `defaults()` turned off:
// `defaults({ bracketDepth: true })` turns it on.

/**
 * Colors brackets by how deeply they're nested, so it's easier to see which
 * ones go together. Code editors call this "rainbow brackets".
 *
 * `defaults()` includes this plugin but leaves it turned off. Turn it on with
 * `defaults({ bracketDepth: true })`. Its stylesheet,
 * `@bamboo-math/input/dom/bracket-depth.css`, is already part of
 * `defaults.css`. Change the three colors it cycles through with
 * `--bamboo-bracket-depth-1-color`, `--bamboo-bracket-depth-2-color` and
 * `--bamboo-bracket-depth-3-color`.
 *
 * For your own CSS, each bracket is marked with `data-bamboo-depth`, where 1 is
 * an outermost pair. In `((a)+(b))`, the outer pair is at depth 1 and both
 * inner pairs are at depth 2. The count continues inside structures, so
 * brackets in a fraction that's in brackets start at 2.
 *
 * Pairs are marked even around something unfinished, as in `(1+)`. A bracket
 * with no partner isn't.
 *
 * @example
 * ```ts
 * import { defaults } from "@bamboo-math/input";
 *
 * const plugins = [defaults({ bracketDepth: true })];
 * ```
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
