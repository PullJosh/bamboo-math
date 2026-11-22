import { equals } from "./equality.js";
import type { Node, SymbolNode } from "./node.js";

/** One step from a node to a child: a property name or an array index. */
export type PathStep = string | number;

/** A node's direct children, each with the path from the node to it. */
export function children(node: Node): [Node, PathStep[]][] {
  const list = (key: string, nodes: readonly Node[]): [Node, PathStep[]][] =>
    nodes.map((child, i) => [child, [key, i]]);
  switch (node.kind) {
    case "rational":
    case "approximate":
    case "constant":
      return [];
    case "symbol":
      return node.subscript ? [[node.subscript, ["subscript"]]] : [];
    case "apply":
    case "call":
      return [
        ...(node.kind === "call"
          ? [[node.function, ["function"]] as [Node, PathStep[]]]
          : []),
        ...list("args", node.args),
      ];
    case "relation":
      return list("operands", node.operands);
    case "system":
      return list("relations", node.relations);
    case "finiteSet":
    case "tuple":
      return list("elements", node.elements);
    case "interval":
      return [
        [node.lower, ["lower"]],
        [node.upper, ["upper"]],
      ];
    case "setBuilder":
      return [
        [node.element, ["element"]],
        ...node.bindings.flatMap((binding, i): [Node, PathStep[]][] => [
          [binding.variable, ["bindings", i, "variable"]],
          ...(binding.domain
            ? [
                [binding.domain, ["bindings", i, "domain"]] as [
                  Node,
                  PathStep[],
                ],
              ]
            : []),
        ]),
        ...list("conditions", node.conditions),
      ];
    case "lambda":
      return [...list("params", node.params), [node.body, ["body"]]];
    case "derivative":
      return [[node.body, ["body"]], ...list("variables", node.variables)];
    case "functionDerivative":
      return [[node.function, ["function"]]];
    case "limit":
      return [
        [node.body, ["body"]],
        [node.variable, ["variable"]],
        [node.point, ["point"]],
      ];
    case "vector":
      return list("entries", node.entries);
    case "matrix":
      return node.rows.flatMap((row, i) =>
        row.map((entry, j): [Node, PathStep[]] => [entry, ["rows", i, j]]),
      );
  }
}

/**
 * Calls `visitor` on every node in the tree, parents before children, with the
 * path from the root. Return `false` to skip a node's children.
 */
export function visit(
  root: Node,
  visitor: (node: Node, path: PathStep[]) => void | boolean,
): void {
  const walk = (node: Node, path: PathStep[]) => {
    if (visitor(node, path) === false) return;
    for (const [child, steps] of children(node))
      walk(child, [...path, ...steps]);
  };
  walk(root, []);
}

/** The node at `path` from `root`, or undefined if there is none. */
export function nodeAt(
  root: Node,
  path: readonly PathStep[],
): Node | undefined {
  let current: unknown = root;
  for (const step of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<PathStep, unknown>)[step];
  }
  return current !== null && typeof current === "object" && "kind" in current
    ? (current as Node)
    : undefined;
}

/**
 * Rebuilds `root` bottom-up: each node's children are transformed first, then
 * `transform` is called on the node holding them. Nodes `transform` returns
 * unchanged keep their identity.
 */
export function mapNodes(
  root: Node,
  transform: (node: Node, path: PathStep[]) => Node,
): Node {
  const walk = (node: Node, path: PathStep[]): Node => {
    let result: Node = node;
    for (const [child, steps] of children(node)) {
      const mapped = walk(child, [...path, ...steps]);
      if (mapped !== child) result = replaceAt(result, steps, mapped);
    }
    return transform(result, path);
  };
  return walk(root, []);
}

/** A copy of `root` with the node at `path` replaced. */
export function replaceAt(
  root: Node,
  path: readonly PathStep[],
  replacement: Node,
): Node {
  const replace = (value: unknown, i: number): unknown => {
    if (i === path.length) return replacement;
    const step = path[i]!;
    if (Array.isArray(value)) {
      const copy = [...value];
      copy[step as number] = replace(value[step as number], i + 1);
      return copy;
    }
    const record = value as Record<PathStep, unknown>;
    return { ...record, [step]: replace(record[step], i + 1) };
  };
  return replace(root, 0) as Node;
}

/**
 * A node that binds symbols, seen in one shape: the symbols it binds, each
 * with its path from the binder, and its body, the children those symbols
 * are bound in. Its other children, such as a limit's point or a binding's
 * domain, are outside its scope.
 */
export interface Binder {
  readonly bound: readonly (readonly [SymbolNode, PathStep[]])[];
  readonly body: readonly (readonly [Node, PathStep[]])[];
}

/**
 * `node` as a binder, or nothing if it binds no symbols: a lambda binds its
 * parameters in its body, a limit its variable in its body, and a
 * set-builder its variables in its element and conditions, which are one
 * body. A derivative isn't a binder, since its value depends on its
 * variables. Every walk that respects binders reads them through this, so
 * a new binder is one case here.
 */
export function binderOf(node: Node): Binder | undefined {
  switch (node.kind) {
    case "lambda":
      return {
        bound: node.params.map((p, i) => [p, ["params", i]]),
        body: [[node.body, ["body"]]],
      };
    case "limit":
      return {
        bound: [[node.variable, ["variable"]]],
        body: [[node.body, ["body"]]],
      };
    case "setBuilder":
      return {
        bound: node.bindings.map((b, i) => [
          b.variable,
          ["bindings", i, "variable"],
        ]),
        body: [
          [node.element, ["element"]],
          ...node.conditions.map((c, i): [Node, PathStep[]] => [
            c,
            ["conditions", i],
          ]),
        ],
      };
    default:
      return undefined;
  }
}

/** Whether two paths from a node are the same. */
const samePath = (a: readonly PathStep[], b: readonly PathStep[]) =>
  a.length === b.length && a.every((step, i) => step === b[i]);

/**
 * A binder's children outside its body, other than the symbols it binds:
 * a limit's point, or a set-builder's domains.
 */
export function outsideOf(node: Node, binder: Binder): [Node, PathStep[]][] {
  const inside = [...binder.bound, ...binder.body].map(([, path]) => path);
  return children(node).filter(
    ([, path]) => !inside.some((other) => samePath(other, path)),
  );
}

/**
 * The symbols that occur free in `root`, in order of first appearance. A
 * symbol is bound in a binder's body (see `binderOf`): inside a lambda that
 * has it as a parameter, a set-builder that binds it, or a limit's body as
 * its variable. A derivative's variables stay free, since its value depends
 * on them.
 */
export function freeSymbols(root: Node): SymbolNode[] {
  const found: SymbolNode[] = [];
  const has = (list: readonly SymbolNode[], s: SymbolNode) =>
    list.some((other) => equals(other, s));
  const walk = (node: Node, bound: readonly SymbolNode[]): void => {
    if (node.kind === "symbol") {
      if (!has(bound, node) && !has(found, node)) found.push(node);
      if (node.subscript) walk(node.subscript, bound);
      return;
    }
    const binder = binderOf(node);
    if (!binder) {
      for (const [child] of children(node)) walk(child, bound);
      return;
    }
    for (const [child] of outsideOf(node, binder)) walk(child, bound);
    const inner = [...bound, ...binder.bound.map(([s]) => s)];
    for (const [child] of binder.body) walk(child, inner);
  };
  walk(root, []);
  return found;
}
