import { isKnownFunction, symbolKey } from "@math-libraries/structs";
import type { LocatedNode } from "@math-libraries/strands";
import type { SemanticStyle } from "../../semantic-style.js";
import { rangeAnchorOf } from "../../view.js";
import { definePlugin } from "../../plugin.js";

// The `names` plugin (ADR 0035): a styler that tags every name, as a hook for
// an app's own CSS. It draws nothing by itself, so it has no stylesheet.

/**
 * AI-GENERATED DESCRIPTION: The plugin that tags the beads of every variable
 * and function name with the name, as a hook for an app's own CSS.
 *
 * Each name's beads get `data-math-name="<name>"`, so a stylesheet can write
 * `[data-math-name="g"] { color: green }`. A variable with a subscript is
 * tagged with its full name as structs keys it, such as `v_max`, and its
 * subscript gets no tag of its own. A known function is tagged with its
 * constant's name, such as `sin`. Brackets around a name aren't tagged. It
 * comes with no stylesheet, since it draws nothing by itself.
 */
export const names = definePlugin("names", () => ({
  semanticStyles: ({ parsed }) =>
    (parsed?.nodes() ?? []).flatMap((n): SemanticStyle[] => {
      const name = nameOf(n);
      if (name === undefined || inSubscript(n)) return [];
      // Brackets around the name aren't part of it.
      const at = rangeAnchorOf(n.range.inner ?? n.range);
      return [{ at, attributes: { name } }];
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
