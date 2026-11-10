import { symbol, toNode, tuple, type NodeLike } from "./build.js";
import { equals } from "./equality.js";
import type { Node, SymbolNode, Tuple } from "./node.js";
import { toDebugString } from "./print.js";
import { children, freeSymbols, replaceAt } from "./traverse.js";

// Putting nodes in for free symbols, respecting binders: what every package
// should use instead of replacing symbols with `mapNodes`, which would also
// replace bound ones and can't see derivatives.

/** A symbol and the node to put in for it. */
export type Replacement = readonly [SymbolNode, Node];

const occursFree = (s: SymbolNode, node: Node) =>
  freeSymbols(node).some((free) => equals(free, s));

/** A symbol like `s`, numbered with a subscript, that none of `avoid` is. */
function fresh(s: SymbolNode, avoid: readonly SymbolNode[]): SymbolNode {
  for (let i = 1; ; i++) {
    const candidate = symbol(s.name, i);
    if (!avoid.some((a) => equals(a, candidate))) return candidate;
  }
}

/**
 * `root` with each symbol in `replacements` replaced, all at once, where it
 * occurs free: `x + y` with x ↦ y and y ↦ x is `y + x`.
 *
 * Bound symbols are left alone: a lambda's parameters, a set-builder's
 * variables, and a limit's variable in its body. Where a replacement would
 * be captured by one of them, the bound symbol is renamed first, to the
 * same name with a numbered subscript: `a` ↦ `x` in `x ↦ x + a` gives
 * `x₁ ↦ x₁ + x`.
 *
 * A derivative's variables are free, but can't be replaced before
 * differentiating: `d/dx x²` at x = 3 is 6, not `d/dx 9`. It throws when a
 * replacement would put a value in for one, or put one into the body.
 *
 * Nodes with nothing replaced in them come back by identity.
 */
export function substituteAll(
  root: Node,
  replacements: readonly Replacement[],
): Node {
  const walk = (node: Node, active: readonly Replacement[]): Node => {
    if (active.length === 0) return node;
    switch (node.kind) {
      case "symbol": {
        const found = active.find(([s]) => equals(s, node));
        if (found) return found[1];
        break;
      }
      case "lambda": {
        const { params, body } = binding(node.params, node.body, active);
        return params === node.params && body === node.body
          ? node
          : { ...node, params, body };
      }
      case "limit": {
        const point = walk(node.point, active);
        const { params, body } = binding([node.variable], node.body, active);
        return point === node.point && body === node.body
          ? node
          : { ...node, point, variable: params[0]!, body };
      }
      case "setBuilder": {
        const bindings = node.bindings.map((b) =>
          b.domain ? { ...b, domain: walk(b.domain, active) } : b,
        );
        const variables = node.bindings.map((b) => b.variable);
        // The element and conditions, as one node, are the binder's body.
        const together: Tuple = tuple(node.element, ...node.conditions);
        const { params, body } = binding(variables, together, active);
        const [element, ...conditions] = (body as Tuple).elements;
        const unchanged =
          body === together && bindings.every((b, i) => b === node.bindings[i]);
        return unchanged
          ? node
          : {
              ...node,
              element: element!,
              conditions,
              bindings: bindings.map((b, i) => ({
                ...b,
                variable: params[i]!,
              })),
            };
      }
      case "derivative": {
        const relevant = active.filter(([s]) => occursFree(s, node.body));
        for (const [s, value] of relevant) {
          const touched = node.variables.find(
            (v) => equals(v, s) || occursFree(v, value),
          );
          if (touched) {
            const v = toDebugString(touched);
            throw new TypeError(
              equals(touched, s)
                ? `Can't put a value in for ${v} inside d/d${v}: differentiate first.`
                : `Can't put ${toDebugString(value)} in for ${toDebugString(s)} inside d/d${v}, since it has ${v} in it: differentiate first.`,
            );
          }
        }
        const body = walk(node.body, relevant);
        return body === node.body ? node : { ...node, body };
      }
    }
    let result: Node = node;
    for (const [child, steps] of children(node)) {
      const mapped = walk(child, active);
      if (mapped !== child) result = replaceAt(result, steps, mapped);
    }
    return result;
  };

  /**
   * A binder's variables and body with the replacements made in the body:
   * those for its variables dropped, and its variables renamed where a
   * replacement would be captured.
   */
  const binding = (
    variables: readonly SymbolNode[],
    body: Node,
    active: readonly Replacement[],
  ) => {
    const outer = active.filter(
      ([s]) => !variables.some((v) => equals(v, s)) && occursFree(s, body),
    );
    if (outer.length === 0) return { params: variables, body };
    const incoming = outer.flatMap(([, value]) => freeSymbols(value));
    let params = variables;
    let inner = body;
    for (const [i, v] of variables.entries()) {
      if (!incoming.some((s) => equals(s, v))) continue;
      const avoid = [...incoming, ...freeSymbols(inner), ...params];
      const renamed = fresh(v, avoid);
      inner = walk(inner, [[v, renamed]]);
      params = params.map((p, j) => (j === i ? renamed : p));
    }
    return { params, body: walk(inner, outer) };
  };

  return walk(root, replacements);
}

/**
 * `root` with `value` put in for the free symbol `target`, respecting
 * binders and refusing to reach inside a derivative's variable: see
 * `substituteAll`. A string names a symbol with no subscript.
 */
export function substitute(
  root: Node,
  target: SymbolNode | string,
  value: NodeLike,
): Node {
  const s = typeof target === "string" ? symbol(target) : target;
  return substituteAll(root, [[s, toNode(value)]]);
}
