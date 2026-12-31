import { isKnownFunction, symbolKey } from "@bamboo-math/structs";
import type { LocatedNode } from "@bamboo-math/strands";
import type { SemanticStyle } from "../../semantic-style.js";
import { rangeAnchorOf } from "../../view.js";
import { definePlugin } from "../../plugin.js";

// The `names` plugin (ADR 0035): a styler that tags every name, as a hook for
// an app's own CSS. It draws nothing by itself, so it has no stylesheet.

/**
 * Lets your CSS style variables and functions by name, such as making every `g`
 * green. The plugin marks each name in the input with an attribute,
 * `data-bamboo-name`, that a stylesheet can match:
 *
 * ```css
 * [data-bamboo-name="g"] {
 *   color: green;
 * }
 * ```
 *
 * It's included in `defaults()`. It changes nothing by itself, so there's no
 * stylesheet to import.
 *
 * A variable with a subscript is marked with its full name, such as `v_max`,
 * and the subscript gets no mark of its own. Functions such as `sin` are marked
 * with their names too. Brackets around a name aren't marked.
 *
 * Names are found by parsing the input's contents, so an input with no grammar
 * has none.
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
