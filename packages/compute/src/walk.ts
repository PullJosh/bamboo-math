import {
  add,
  children,
  negate,
  nodeAt,
  replaceAt,
  type Node,
  type PathStep,
} from "@math-libraries/structs";

// Walking a tree to rewrite it. Every operation acts on each subexpression of
// the node it is given, or only inside the subtree at `at`, and gives back the
// same node, by identity, wherever it changed nothing.

export interface OperationOptions {
  /** Only act inside the subtree at this path. */
  readonly at?: readonly PathStep[];
}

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

/**
 * `node` with `transform` applied to each child, keeping its identity if none
 * changed. A node whose children changed is rebuilt in its canonical shape
 * (structs ADR 0001), so a negation of a number that's now positive is that
 * number's negative, and a sum among a sum's terms that isn't grouped is
 * spread into them.
 */
export function mapChildren(
  node: Node,
  transform: (child: Node) => Node,
): Node {
  let result = node;
  for (const [child, steps] of children(node)) {
    const mapped = transform(child);
    if (mapped !== child) result = replaceAt(result, steps, mapped);
  }
  return result === node ? node : canonical(result);
}

/**
 * `node` in its canonical shape. A sum keeps its style; a negation folded into
 * a number has the number's.
 */
function canonical(node: Node): Node {
  if (node.kind !== "apply") return node;
  if (node.operator === "add") {
    const built = add(...node.args);
    return built.args.length === node.args.length
      ? node
      : { ...built, ...(node.style && { style: node.style }) };
  }
  if (node.operator === "negate" && node.args.length === 1) {
    const built = negate(node.args[0]!);
    return built.kind === "rational" ? built : node;
  }
  return node;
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
 * first, then `rewrite` on the node holding them. A sum's terms are its
 * arguments, so `rewrite` sees each sum whole (structs ADR 0001).
 */
export function rewriteBottomUp(
  root: Node,
  rewrite: (node: Node) => Node,
  at?: readonly PathStep[],
): Node {
  const walk = (node: Node): Node =>
    rewrite(mapChildren(node, (child) => walk(child)));
  return within(root, at, walk);
}
