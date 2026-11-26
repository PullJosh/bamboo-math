import { isKnownFunction, symbolKey } from "@math-libraries/structs";
import type { LocatedNode } from "@math-libraries/strands";
import type { SemanticStyle } from "../../semantic-style.js";
import type { RangeAnchor } from "../../view.js";
import { definePlugin } from "../../plugin.js";

// The `names` plugin (ADR 0035): a styler that tags every name, as a hook for
// an app's own CSS. It draws nothing by itself, so it has no stylesheet.

/**
 * Name tags: `data-math-name="<name>"` on the beads of every symbol and every
 * function name, so an app's stylesheet can write
 * `[data-math-name="g"] { color: green }`. A symbol with a subscript is
 * tagged with its full name, as structs looks it up (`v_max`), and the
 * subscript isn't tagged with names of its own. A known function is tagged
 * with its constant's name (`sin`). Brackets around a name aren't tagged.
 */
export const names = definePlugin("names", () => ({
  semanticStyles: ({ parsed }) =>
    (parsed?.nodes() ?? []).flatMap((n): SemanticStyle[] => {
      const name = nameOf(n);
      if (name === undefined || inSubscript(n)) return [];
      return [{ at: inside(n), attributes: { name } }];
    }),
}));

/** The name a node is written as, if it's a symbol or a function name. */
function nameOf({ node }: LocatedNode): string | undefined {
  if (node.kind === "symbol") return symbolKey(node);
  if (node.kind === "constant" && isKnownFunction(node.name)) return node.name;
  return undefined;
}

/** Whether a node is in a symbol's subscript, so part of the symbol's name. */
function inSubscript(n: LocatedNode): boolean {
  for (let up = n.parent; up; up = up.parent) {
    if (up.node.kind === "symbol") return true;
  }
  return false;
}

/** A node's beads inside any brackets around it. */
function inside({ range }: LocatedNode): RangeAnchor {
  const { start, end } = range.inner ?? range;
  return { path: start.path, start: start.gap, end: end.gap };
}
