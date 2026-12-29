import {
  children,
  freeSymbols,
  symbolKey,
  type Node,
  type Piecewise,
} from "@bamboo-math/structs";

/**
 * The first piecewise function in `node` with `variable` in it, if any. What
 * looks for the places an expression may break doesn't look at the
 * conditions of one yet, so `domain`, `findLimit` and `integrate` stop at it
 * instead of missing a break.
 */
export function casesIn(node: Node, variable: string): Piecewise | undefined {
  if (!freeSymbols(node).some((s) => symbolKey(s) === variable)) {
    return undefined;
  }
  if (node.kind === "piecewise") return node;
  for (const [child] of children(node)) {
    const found = casesIn(child, variable);
    if (found) return found;
  }
  return undefined;
}
