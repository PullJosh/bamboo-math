import { canonicalShape, symbol, toNode, type NodeLike } from "./build.js";
import { equals } from "./equality.js";
import type { Node, SymbolNode } from "./node.js";
import { toDebugString } from "./print.js";
import {
  binderOf,
  changesTo,
  children,
  freeSymbols,
  outsideOf,
  replaceEach,
  type Binder,
  type Change,
} from "./traverse.js";

// Putting nodes in for free symbols, respecting binders: what every package
// should use instead of replacing symbols with `mapNodes`, which would also
// replace bound ones and can't see derivatives.

/**
 * A symbol and the node to put in for it, as
 * {@link substituteAll} takes them.
 */
export type Replacement = readonly [SymbolNode, Node];

const among = (s: SymbolNode, symbols: readonly SymbolNode[]) =>
  symbols.some((other) => equals(other, s));

/** A symbol like `s`, numbered with a subscript, that none of `avoid` is. */
function fresh(s: SymbolNode, avoid: readonly SymbolNode[]): SymbolNode {
  for (let i = 1; ; i++) {
    const candidate = symbol(s.name, i);
    if (!avoid.some((a) => equals(a, candidate))) return candidate;
  }
}

/**
 * `root` with every free occurrence of each
 * symbol in `replacements` replaced, all at once. Since the replacements
 * happen together, swapping works: `x + y` with `x ↦ y` and `y ↦ x` gives
 * `y + x`. Use {@link substitute} for a single symbol.
 *
 * Bound symbols are left alone: a lambda's parameters, a set-builder's
 * variables, a limit's or a definite integral's variable in its body, and
 * the parameters of a function definition such as `f(x) = x²`. When a replacement would be
 * captured by a binder, the bound symbol is renamed first, to the same name
 * with a numbered subscript.
 *
 * Each node a replacement goes into has the shape the builders would give
 * it: with `n ↦ 2`, `x − n` gives `x + (−2)`, whose second term is the
 * rational −2. A sum put in for a term of a sum is spread among its terms,
 * unless it's grouped.
 *
 * Parts of the tree with nothing replaced in them come back unchanged, as
 * the same objects.
 *
 * @example
 * ```ts
 * import { add, lambda, substituteAll, symbol } from "@bamboo-math/structs";
 *
 * substituteAll(lambda(["x"], add("x", "a")), [[symbol("a"), symbol("x")]]);
 * // x₁ ↦ x₁ + x
 * ```
 *
 * @throws {TypeError} If a replacement would put a value in for a
 * derivative's variable inside that derivative, such as `x = 3` inside
 * `d/dx x²`, or bring that variable into it. Differentiate first. The same
 * goes for an indefinite integral's variable, as `x` in `∫ x² dx`:
 * integrate first.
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
      case "derivative":
      case "integral": {
        // An indefinite integral, like a derivative, is a function of its
        // variable; a definite one is a binder, below.
        if (node.kind === "integral" && node.bounds) break;
        const [variables, operation, verb] =
          node.kind === "derivative"
            ? [node.variables, (v: string) => `d/d${v}`, "differentiate"]
            : [[node.variable], (v: string) => `∫ … d${v}`, "integrate"];
        const free = freeSymbols(node.body);
        const relevant = active.filter(([s]) => among(s, free));
        for (const [s, value] of relevant) {
          const inValue = freeSymbols(value);
          const touched = variables.find(
            (v) => equals(v, s) || among(v, inValue),
          );
          if (touched) {
            const v = toDebugString(touched);
            throw new TypeError(
              equals(touched, s)
                ? `Can't put a value in for ${v} inside ${operation(v)}: ${verb} first.`
                : `Can't put ${toDebugString(value)} in for ${toDebugString(s)} inside ${operation(v)}, since it has ${v} in it: ${verb} first.`,
            );
          }
        }
        const body = walk(node.body, relevant);
        return body === node.body ? node : { ...node, body };
      }
    }
    const binder = binderOf(node);
    if (binder) return bound(node, binder, active);
    const changes = changesTo(children(node), (child) => walk(child, active));
    return changes.length === 0
      ? node
      : canonicalShape(replaceEach(node, changes));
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
    const changes = changesTo(outsideOf(node, binder), (child) =>
      walk(child, active),
    );
    let symbols = binder.bound.map(([s]) => s);
    let body = binder.body.map(([child]) => child);
    const freeInBody = () => body.flatMap((child) => freeSymbols(child));
    const free = freeInBody();
    const outer = active.filter(([s]) => !among(s, symbols) && among(s, free));
    if (outer.length === 0) return replaceEach(node, changes);
    const incoming = outer.flatMap(([, value]) => freeSymbols(value));
    for (const [i, v] of symbols.entries()) {
      if (!among(v, incoming)) continue;
      const renamed = fresh(v, [...incoming, ...freeInBody(), ...symbols]);
      body = body.map((child) => walk(child, [[v, renamed]]));
      symbols = symbols.map((s, j) => (j === i ? renamed : s));
    }
    body = body.map((child) => walk(child, outer));
    for (const [i, [s, steps]] of binder.bound.entries()) {
      if (symbols[i] !== s) changes.push([steps, symbols[i]!] as Change);
    }
    for (const [i, [child, steps]] of binder.body.entries()) {
      if (body[i] !== child) changes.push([steps, body[i]!] as Change);
    }
    return replaceEach(node, changes);
  };

  return walk(root, replacements);
}

/**
 * `root` with `value` put in for every free
 * occurrence of `target`. A string `target` names a symbol with no
 * subscript. Bound symbols are left alone and renamed where needed, as
 * described for {@link substituteAll}.
 *
 * Use this rather than {@link mapNodes} to replace symbols, since
 * `mapNodes` would also replace bound ones.
 *
 * @example
 * ```ts
 * import { add, power, substitute } from "@bamboo-math/structs";
 *
 * substitute(add(power("x", 2), "x"), "x", 3); // 3² + 3
 * ```
 *
 * @throws {TypeError} If `value` would go in for a derivative's or an
 * indefinite integral's variable inside it. Differentiate or integrate
 * first.
 */
export function substitute(
  root: Node,
  target: SymbolNode | string,
  value: NodeLike,
): Node {
  const s = typeof target === "string" ? symbol(target) : target;
  return substituteAll(root, [[s, toNode(value)]]);
}
