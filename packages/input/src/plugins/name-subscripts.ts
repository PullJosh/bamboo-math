import type { LocatedNode } from "@bamboo-math/strands";
import type { Context } from "@bamboo-math/structs";

// For stylers that mark variables by name.

/**
 * Whether a node is in a subscript that's part of a variable's name, as the
 * `x` in `v_max` is, so it isn't a variable of its own. The subscript of a
 * name the context declares as indexed is an index instead, as the `n` in
 * `a_n` may be, unless that name is itself in such a subscript.
 */
export function isPartOfName(
  n: LocatedNode,
  context: Context | undefined,
): boolean {
  for (let up = n.parent; up; up = up.parent) {
    const { node } = up;
    if (node.kind === "symbol" && !context?.indexed?.includes(node.name)) {
      return true;
    }
  }
  return false;
}
