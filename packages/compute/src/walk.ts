import {
  children,
  nodeAt,
  replaceAt,
  type Node,
  type PathStep,
} from "@math-libraries/structs";
import { isSum } from "./polynomial.js";

// Walking a tree to rewrite it. Every operation acts on each subexpression of
// the node it is given, or only inside the subtree at `at`, and gives back the
// same node, by identity, wherever it changed nothing.

export interface OperationOptions {
  /** Only act inside the subtree at this path. */
  readonly at?: readonly PathStep[];
}

/** Whether `node` is one piece of a longer sum: `x + 2` in `x + 2 - 3`. */
const isPiece = (node: Node, parent: Node | undefined): boolean =>
  isSum(node) && !node.style?.grouped && parent !== undefined && isSum(parent);

/** The node holding the one at `path`, if it isn't the root. */
function parentOf(root: Node, path: readonly PathStep[]): Node | undefined {
  // A path step into a node is sometimes two entries (`"args", 1`) and
  // sometimes three (`"rows", 0, 1`), so try each prefix.
  for (let length = path.length - 1; length >= 0; length--) {
    const parent = nodeAt(root, path.slice(0, length));
    if (parent) return parent;
  }
  return undefined;
}

/** `node` with `transform` applied to each child, keeping its identity if none changed. */
export function mapChildren(
  node: Node,
  transform: (child: Node) => Node,
): Node {
  let result = node;
  for (const [child, steps] of children(node)) {
    const mapped = transform(child);
    if (mapped !== child) result = replaceAt(result, steps, mapped);
  }
  return result;
}

/**
 * `root` with `transform` applied to the node at `at`, which is given the
 * node holding it. Throws if there is no node at `at`.
 */
export function within(
  root: Node,
  at: readonly PathStep[] = [],
  transform: (node: Node, parent: Node | undefined) => Node,
): Node {
  const target = nodeAt(root, at);
  if (!target) {
    throw new RangeError(`There is no node at ${JSON.stringify(at)}`);
  }
  const result = transform(target, parentOf(root, at));
  return result === target ? root : replaceAt(root, at, result);
}

/**
 * Rebuilds `root` bottom-up inside the subtree at `at`: each node's children
 * first, then `rewrite` on the node holding them. A piece of a longer sum is
 * skipped, so `rewrite` sees each sum once, whole, and can read all its terms.
 */
export function rewriteBottomUp(
  root: Node,
  rewrite: (node: Node) => Node,
  at?: readonly PathStep[],
): Node {
  const walk = (node: Node, parent: Node | undefined): Node => {
    const result = mapChildren(node, (child) => walk(child, node));
    return isPiece(node, parent) ? result : rewrite(result);
  };
  return within(root, at, walk);
}
