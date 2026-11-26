import { equals } from "./equality.js";
import { keyOf } from "./key.js";
import type { Node, Relation, SymbolNode } from "./node.js";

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
      return list("args", node.args);
    case "call":
      return [[node.function, ["function"]], ...list("args", node.args)];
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
        ...node.bindings.flatMap((binding, i): [Node, PathStep[]][] =>
          binding.domain
            ? [
                [binding.variable, ["bindings", i, "variable"]],
                [binding.domain, ["bindings", i, "domain"]],
              ]
            : [[binding.variable, ["bindings", i, "variable"]]],
        ),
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
  const walk = (node: Node, path: PathStep[]): Node =>
    transform(
      replaceEach(
        node,
        changesTo(children(node), (child, steps) =>
          walk(child, [...path, ...steps]),
        ),
      ),
      path,
    );
  return walk(root, []);
}

/** A change to make to a node: what to put at a path from it. */
export type Change = readonly [readonly PathStep[], Node];

/**
 * The changes `transform` makes to some of a node's children, given as
 * `children` gives them: one for each child it gives back as a different
 * node.
 */
export function changesTo(
  each: readonly (readonly [Node, readonly PathStep[]])[],
  transform: (child: Node, steps: readonly PathStep[]) => Node,
): Change[] {
  const changes: Change[] = [];
  for (const [child, steps] of each) {
    const mapped = transform(child, steps);
    if (mapped !== child) changes.push([steps, mapped]);
  }
  return changes;
}

/**
 * A copy of `node` with each of `changes` made, or `node` itself with none.
 * Each object and array on their paths is copied once, however many changes
 * go through it, so changing every argument of a long sum is linear.
 */
export function replaceEach(node: Node, changes: readonly Change[]): Node {
  if (changes.length === 0) return node;
  if (changes.length === 1) return replaceAt(node, ...changes[0]!);
  type Container = Record<PathStep, unknown>;
  const copies = new Set<unknown>();
  const copy = (value: unknown): Container => {
    const copied = Array.isArray(value)
      ? [...(value as unknown[])]
      : { ...(value as object) };
    copies.add(copied);
    return copied as unknown as Container;
  };
  const root = copy(node);
  for (const [path, replacement] of changes) {
    let current = root;
    for (const step of path.slice(0, -1)) {
      let next = current[step];
      if (!copies.has(next)) current[step] = next = copy(next);
      current = next as Container;
    }
    current[path.at(-1)!] = replacement;
  }
  return root as unknown as Node;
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
 * body, and a function definition `f(x, y) = body` its parameters in its
 * right side. A derivative isn't a binder, since its value depends on its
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
    case "relation":
      return functionDefinition(node);
    default:
      return undefined;
  }
}

/**
 * A relation as a function definition: `=` whose left side is a call of a
 * symbol on one or more distinct symbols, as in `f(x, y) = x² + y²`. The
 * call's arguments are the symbols it binds, and its right side is its
 * body. The function's own name isn't bound: it stays free, as what the
 * definition is about.
 */
function functionDefinition(node: Relation): Binder | undefined {
  if (node.operators.length !== 1 || node.operators[0] !== "eq") return;
  const [left, right] = node.operands as [Node, Node];
  if (left.kind !== "call" || left.function.kind !== "symbol") return;
  const params: SymbolNode[] = [];
  for (const arg of left.args) {
    if (arg.kind !== "symbol" || params.some((p) => equals(p, arg))) return;
    params.push(arg);
  }
  if (params.length === 0) return;
  return {
    bound: params.map((p, i) => [p, ["operands", 0, "args", i]]),
    body: [[right, ["operands", 1]]],
  };
}

/** Whether two paths from a node are the same. */
const samePath = (a: readonly PathStep[], b: readonly PathStep[]) =>
  a.length === b.length && a.every((step, i) => step === b[i]);

/** Whether `path` is a proper prefix of `other`. */
const isAbove = (path: readonly PathStep[], other: readonly PathStep[]) =>
  path.length < other.length && path.every((step, i) => step === other[i]);

/**
 * The nodes in a binder outside its body and the symbols it binds, each
 * with its path from the binder: a limit's point, a set-builder's domains,
 * or the function name on a definition's left side. A child that holds a
 * bound symbol deeper down, such as a definition's call `f(x, y)`, isn't
 * outside itself, but its other parts are.
 */
export function outsideOf(node: Node, binder: Binder): [Node, PathStep[]][] {
  const inside = [...binder.bound, ...binder.body].map(([, path]) => path);
  const outside = (
    parent: Node,
    from: readonly PathStep[],
  ): [Node, PathStep[]][] =>
    children(parent).flatMap(([child, steps]) => {
      const path = [...from, ...steps];
      if (inside.some((other) => samePath(other, path))) return [];
      if (inside.some((other) => isAbove(path, other))) {
        return outside(child, path);
      }
      return [[child, path]];
    });
  return outside(node, []);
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
  const seen = new Set<string>();
  const walk = (node: Node, bound: readonly SymbolNode[]): void => {
    if (node.kind === "symbol") {
      if (!bound.some((s) => equals(s, node))) {
        const key = keyOf(node);
        if (!seen.has(key)) {
          seen.add(key);
          found.push(node);
        }
      }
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

/** What binds a symbol: see `bindingAt`. */
export interface Binding {
  /** The binder's path from the root. */
  binder: PathStep[];
  /** The symbol's index among the symbols the binder binds. */
  index: number;
}

/**
 * What binds the symbol at `path` in `root`: the binder's path, and the
 * symbol's index among the symbols it binds (see `binderOf`), or nothing if
 * it's free or not a symbol. Each binder the path goes through binds the
 * symbol if the path goes on to one of its bound symbols, or into its body
 * to a symbol equal to one of them, and the innermost such binder wins. A
 * symbol in a bound symbol's subscript is bound only by the binders around
 * that one.
 */
export function bindingAt(
  root: Node,
  path: readonly PathStep[],
): Binding | undefined {
  const symbol = nodeAt(root, path);
  if (symbol?.kind !== "symbol") return undefined;
  let found: Binding | undefined;
  for (let depth = 0; depth < path.length; depth++) {
    const node = nodeAt(root, path.slice(0, depth));
    const binder = node && binderOf(node);
    if (!binder) continue;
    const rest = path.slice(depth);
    const at = binder.bound.findIndex(([, steps]) => startsWith(rest, steps));
    if (at >= 0) {
      if (rest.length === binder.bound[at]![1].length) {
        found = { binder: path.slice(0, depth), index: at };
      }
      continue;
    }
    if (!binder.body.some(([, steps]) => startsWith(rest, steps))) continue;
    const index = binder.bound.findIndex(([bound]) => equals(bound, symbol));
    if (index >= 0) found = { binder: path.slice(0, depth), index };
  }
  return found;
}

/** Whether `path` starts with the steps of `prefix`. */
const startsWith = (path: readonly PathStep[], prefix: readonly PathStep[]) =>
  prefix.length <= path.length && prefix.every((step, i) => step === path[i]);
