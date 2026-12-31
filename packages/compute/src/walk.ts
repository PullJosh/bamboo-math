import {
  canonicalShape,
  children,
  nodeAt,
  replaceAt,
  type Node,
  type PathStep,
} from "@bamboo-math/structs";

// Walking a tree to rewrite it. Every operation acts on each subexpression of
// the node it is given, or only inside the subtree at `at`, and gives back the
// same node, by identity, wherever it changed nothing.

/**
 * Options shared by the functions that rewrite an expression, such as
 * {@link expand} and {@link factor}. By default they rewrite every part of the
 * expression they're given.
 */
export interface OperationOptions {
  /**
   * Rewrites only one part of the expression, and leaves the rest as it is.
   * Give the path to that part: the property names and indexes that lead to it
   * from the top. For example, `["operands", 1]` is the right side of an
   * equation, and `["args", 0]` is the first term of a sum. Leave it out to
   * rewrite the whole expression.
   *
   * If nothing is at the path, the function throws a `RangeError`.
   * {@link nodeAt} in `@bamboo-math/structs` shows what a path leads to.
   */
  readonly at?: readonly PathStep[];
}

/**
 * `node` with `transform` applied to each child, keeping its identity if none
 * changed. A node whose children changed is put in its canonical shape
 * (structs ADR 0001), so a negation of a number that's now positive is that
 * number's negative, and a sum among a sum's terms that isn't grouped is
 * spread into them.
 */
export function mapChildren(
  node: Node,
  transform: (child: Node) => Node,
): Node {
  if (node.kind === "apply") {
    // Most nodes are applications: their arguments are copied once, however
    // many change.
    let args: Node[] | undefined;
    node.args.forEach((child, i) => {
      const mapped = transform(child);
      if (mapped !== child) (args ??= [...node.args])[i] = mapped;
    });
    return args ? canonicalShape({ ...node, args } as Node) : node;
  }
  let result: Node = node;
  for (const [child, steps] of children(node)) {
    const mapped = transform(child);
    if (mapped !== child) result = replaceAt(result, steps, mapped);
  }
  return result;
}

/**
 * `root` with `transform` applied to the node at `at`. Throws if there is no
 * node at `at`.
 */
export function within(
  root: Node,
  at: readonly PathStep[] = [],
  transform: (node: Node) => Node,
): Node {
  const target = nodeAt(root, at);
  if (!target) {
    throw new RangeError(`There is no node at ${JSON.stringify(at)}`);
  }
  const result = transform(target);
  return result === target ? root : replaceAt(root, at, result);
}

/**
 * Rebuilds `root` bottom-up inside the subtree at `at`: each node's children
 * first, then `rewrite` on the node holding them. A sum's terms are its
 * arguments, so `rewrite` sees each sum whole (structs ADR 0001).
 */
export function rewriteBottomUp(
  root: Node,
  rewrite: (node: Node) => Node,
  at?: readonly PathStep[],
): Node {
  const walk = (node: Node): Node => rewrite(mapChildren(node, walk));
  return within(root, at, walk);
}
