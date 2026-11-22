import { symbol, toNode, type NodeLike } from "./build.js";
import { equals } from "./equality.js";
import type { Node, SymbolNode } from "./node.js";
import { toDebugString } from "./print.js";
import {
  binderOf,
  children,
  freeSymbols,
  outsideOf,
  replaceAt,
  type Binder,
} from "./traverse.js";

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
    const binder = binderOf(node);
    if (binder) return bound(node, binder, active);
    let result: Node = node;
    for (const [child, steps] of children(node)) {
      const mapped = walk(child, active);
      if (mapped !== child) result = replaceAt(result, steps, mapped);
    }
    return result;
  };

  /**
   * A binder with the replacements made outside its body as anywhere, and
   * in its body without those for its own symbols, which are renamed where
   * a replacement would be captured.
   */
  const bound = (
    node: Node,
    binder: Binder,
    active: readonly Replacement[],
  ): Node => {
    let result = node;
    for (const [child, steps] of outsideOf(node, binder)) {
      const mapped = walk(child, active);
      if (mapped !== child) result = replaceAt(result, steps, mapped);
    }
    let symbols = binder.bound.map(([s]) => s);
    let body = binder.body.map(([child]) => child);
    const freeInBody = () => body.flatMap((child) => freeSymbols(child));
    const outer = active.filter(
      ([s]) =>
        !symbols.some((v) => equals(v, s)) &&
        body.some((child) => occursFree(s, child)),
    );
    if (outer.length === 0) return result;
    const incoming = outer.flatMap(([, value]) => freeSymbols(value));
    for (const [i, v] of symbols.entries()) {
      if (!incoming.some((s) => equals(s, v))) continue;
      const renamed = fresh(v, [...incoming, ...freeInBody(), ...symbols]);
      body = body.map((child) => walk(child, [[v, renamed]]));
      symbols = symbols.map((s, j) => (j === i ? renamed : s));
    }
    body = body.map((child) => walk(child, outer));
    for (const [i, [s, steps]] of binder.bound.entries()) {
      if (symbols[i] !== s) result = replaceAt(result, steps, symbols[i]!);
    }
    for (const [i, [child, steps]] of binder.body.entries()) {
      if (body[i] !== child) result = replaceAt(result, steps, body[i]!);
    }
    return result;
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
