import { equals } from "./equality.js";
import { keyOf } from "./key.js";
import type { Node, Relation, SymbolNode } from "./node.js";

/**
 * A `PathStep` is one step on the way from a piece of math to something inside
 * it. It's either a field's name, such as `"args"`, or a position in a list,
 * such as 1.
 *
 * You'll meet it as part of a path, which is an array of steps. In `x + 5`, the
 * path to the 5 is `["args", 1]`: take the sum's `args`, then the item at
 * position 1. {@link visit} and {@link children} give you paths, and
 * {@link nodeAt} and {@link replaceAt} use them.
 */
export type PathStep = string | number;

/**
 * Lists the pieces directly inside some math, and where each one is. For
 * `x + 5`, they're `x` and 5. It works the same way for every kind of math, so
 * your code doesn't have to know which fields each kind has.
 *
 * Each item is a pair of the piece and its path, which is the list of steps
 * that leads to it. To go all the way down instead of one level, use
 * {@link visit}.
 *
 * @param node - The math to look inside.
 *
 * @returns The pieces with their paths, in order. It's empty for math with
 * nothing inside it, such as a number.
 *
 * @example
 * ```ts
 * import { add, children } from "@bamboo-math/structs";
 *
 * for (const [child, path] of children(add("x", 5))) {
 *   console.log(child.kind, path);
 * }
 * // symbol ["args", 0]
 * // rational ["args", 1]
 * ```
 */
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
    case "integral":
      return [
        [node.body, ["body"]],
        [node.variable, ["variable"]],
        ...(node.bounds
          ? ([
              [node.bounds.lower, ["bounds", "lower"]],
              [node.bounds.upper, ["bounds", "upper"]],
            ] as [Node, PathStep[]][])
          : []),
      ];
    case "summation":
    case "product":
      return [
        [node.body, ["body"]],
        [node.variable, ["variable"]],
        [node.bounds.lower, ["bounds", "lower"]],
        [node.bounds.upper, ["bounds", "upper"]],
      ];
    case "piecewise":
      return [
        ...node.cases.flatMap(
          ({ value, condition }, i): [Node, PathStep[]][] => [
            [value, ["cases", i, "value"]],
            [condition, ["cases", i, "condition"]],
          ],
        ),
        ...(node.otherwise
          ? ([[node.otherwise, ["otherwise"]]] as [Node, PathStep[]][])
          : []),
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
 * Calls a function on a piece of math and on everything inside it, at every
 * depth. Use it to search an expression, or to collect things from it.
 *
 * The outer math comes before what's inside it. To change the math as you go,
 * use {@link mapNodes}. To find which variables an expression uses, there's
 * {@link freeSymbols}.
 *
 * @param root - The math to go through.
 * @param visitor - The function to call. It gets each piece of math and its
 * path from `root`, such as `["args", 1]`, which is empty for `root` itself.
 * Return `false` to skip what's inside that piece.
 *
 * @example
 * ```ts
 * import { add, multiply, visit } from "@bamboo-math/structs";
 *
 * const numbers: string[] = [];
 * visit(add(multiply(2, "x"), 5), (node) => {
 *   if (node.kind === "rational") numbers.push(node.numerator);
 * });
 * numbers; // → ["2", "5"]
 * ```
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

/**
 * Gets the piece of math at a certain place inside a larger one. In `x + 5`,
 * the place `["args", 1]` holds the 5.
 *
 * @param root - The math to look inside.
 * @param path - The steps from `root` to the piece: field names, and positions
 * in lists. You get paths from functions such as {@link visit}. An empty path
 * gives `root` itself.
 *
 * @returns The piece, or `undefined` if the path doesn't lead to one.
 *
 * @example
 * ```ts
 * import { add, nodeAt } from "@bamboo-math/structs";
 *
 * nodeAt(add("x", 5), ["args", 1]); // the number 5
 * ```
 */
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
 * Makes a changed copy of some math, by calling your function on every piece of
 * it. Whatever your function returns takes that piece's place.
 *
 * To replace a variable with a value, use {@link substitute} instead. It knows
 * to leave alone an `n` that only counts the steps of a sum such as
 * `∑_{n=1}^5 n²`, and this doesn't.
 *
 * It works from the inside out, so by the time your function gets a sum, the
 * terms have already been changed. The original math isn't touched, and any
 * part where nothing changed is reused as the same object.
 *
 * If your function changes the insides of an operation such as a sum, pass the
 * result through {@link canonicalShape}, which stores it the way the rest of
 * Bamboo expects. The same goes for an operation around something you replaced:
 * replacing `x` with a sum in `x + 1` leaves a sum inside a sum.
 *
 * @param root - The math to change.
 * @param transform - The function to call on each piece. It also gets the
 * piece's path from `root`, such as `["args", 1]`. Return the piece unchanged
 * to keep it.
 *
 * @example
 * ```ts
 * import { add, integer, mapNodes } from "@bamboo-math/structs";
 *
 * // Change every 2 to a 3.
 * mapNodes(add("x", 2), (node) =>
 *   node.kind === "rational" && node.numerator === "2" && node.denominator === "1"
 *     ? integer(3)
 *     : node,
 * ); // x + 3
 * ```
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

/**
 * Makes a copy of some math with one piece swapped for another. In `x + 5`,
 * replacing what's at `["args", 1]` with 7 gives `x + 7`. The original isn't
 * changed, and the copy shares the parts that stay the same.
 *
 * To replace a variable everywhere it's used, see {@link substitute}.
 *
 * @param root - The math to copy.
 * @param path - The steps from `root` to the piece to replace: field names, and
 * positions in lists. It has to lead to a piece that exists, which isn't
 * checked. You get paths from functions such as {@link visit}.
 * @param replacement - What to put there. A plain number or name has to go
 * through {@link toNode} first.
 *
 * @example
 * ```ts
 * import { add, integer, replaceAt } from "@bamboo-math/structs";
 *
 * replaceAt(add("x", 5), ["args", 1], integer(7)); // x + 7
 * ```
 */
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
 * parameters in its body, a limit, a sum or product over an index or a definite
 * integral its variable in its body, a set-builder its variables in its element and conditions,
 * which are one body, and a function definition `f(x, y) = body` its
 * parameters in its right side. A derivative and an indefinite integral
 * aren't binders, since their values depend on their variables. Every walk that respects binders reads them through this, so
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
    case "summation":
    case "product":
      return {
        bound: [[node.variable, ["variable"]]],
        body: [[node.body, ["body"]]],
      };
    case "integral":
      // Only a definite integral binds: an indefinite one is a function of
      // its variable, as a derivative is.
      return node.bounds
        ? {
            bound: [[node.variable, ["variable"]]],
            body: [[node.body, ["body"]]],
          }
        : undefined;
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
 * Finds the variables that an expression needs values for. For `x + y`, they're
 * `x` and `y`. For a sum such as `∑_{n=1}^5 (a · n)`, there's only `a`, because
 * the sum itself gives `n` its values. A variable that still needs a value from
 * outside is called free, and one like `n` is called bound.
 *
 * You get each symbol once, in the order they first appear. That includes the
 * names of functions such as `f`, but not constants such as π or `sin`. For
 * `xₙ`, you get both `xₙ` and the `n` in its subscript.
 *
 * These are bound, so they're left out:
 *
 * - the variable of a limit, of a sum or product with an index, or of an
 *   integral with bounds, inside the expression it applies to
 * - the inputs of a function such as `x ↦ x²`, or of a definition such as
 *   `f(x) = x²`
 * - the variables of a set such as `{x | x > 0}`
 *
 * The variable of a derivative or of an integral without bounds is free,
 * because the answer depends on it.
 *
 * @param root - The expression to look through.
 *
 * @example
 * ```ts
 * import { add, freeSymbols, multiply, summation } from "@bamboo-math/structs";
 *
 * freeSymbols(add("x", "y")); // → [x, y]
 * freeSymbols(summation(multiply("a", "n"), "n", 1, 5)); // → [a]
 * ```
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

/**
 * A `Binding` tells you which part of an expression gives a variable its
 * values. In `∑_{n=1}^5 n²`, that's the sum, which runs `n` from 1 to 5. A
 * variable like this is called bound. You get a `Binding` by asking
 * {@link bindingAt} about a variable.
 */
export interface Binding {
  /**
   * Where to find the math that gives the variable its values: the steps from
   * the whole expression to it. It's empty if that's the whole expression. Pass
   * it to {@link nodeAt} to get the math itself, which can be a sum or product
   * with an index, a limit, an integral with bounds, a function such as
   * `x ↦ x²`, a set such as `{x | x > 0}`, or a definition such as `f(x) = x²`.
   */
  binder: PathStep[];
  /**
   * Which of that math's variables this is, counting from 0. It matters for a
   * function with several inputs, such as `(x, y) ↦ x + y`, where `y` is 1, and
   * for a set with several variables. Otherwise it's 0.
   */
  index: number;
}

/**
 * Finds what gives a variable its values, if anything in the expression does.
 * In `∑_{n=1}^5 n²`, the `n` in `n²` gets its values from the sum. An editor
 * could use this to highlight the two together.
 *
 * A variable like this is called bound. One that needs a value from outside the
 * expression is called free, and {@link freeSymbols} lists those.
 *
 * When the same name is bound twice, as in a sum inside a sum, the innermost
 * one counts. The `n` in `n=1` counts as bound by the sum too.
 *
 * @param root - The whole expression.
 * @param path - The steps from `root` to the variable, such as
 * `["body", "args", 0]`. You get paths from functions such as {@link visit}.
 *
 * @returns Where the variable is bound, or `undefined` if it's free or there's
 * no variable at `path`.
 *
 * @example
 * ```ts
 * import { bindingAt, power, summation } from "@bamboo-math/structs";
 *
 * // The n of n² gets its values from the sum, which is the whole expression.
 * const sum = summation(power("n", 2), "n", 1, 5);
 * bindingAt(sum, ["body", "args", 0]); // → { binder: [], index: 0 }
 * ```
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
