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

/** Pairs a symbol with what to put in its place, for {@link substituteAll}. */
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
 * Replaces several variables at once. In `x + y`, you can put in 2 for `x` and
 * 3 for `y` to get `2 + 3`. For one variable, {@link substitute} is simpler. It
 * doesn't work out the answer; `evaluateExact` from `@bamboo-math/compute`
 * does.
 *
 * All the replacements happen together, so none of them affects another.
 * Swapping `x` and `y` in `x + y` gives `y + x`.
 *
 * Some variables get their values from the math around them, such as `n` in
 * `∑_{n=1}^5 n²`, which the sum runs from 1 to 5. Those are left alone.
 * {@link freeSymbols} tells you which variables can be replaced. If what you
 * put in uses the same name, the inner variable is renamed to keep the two
 * apart, as in the example.
 *
 * The result is stored just as if you'd built it with functions such as
 * {@link add}. In `x − n`, putting in 2 for `n` gives `x − 2`, and putting in a
 * sum for a term of a sum merges the two, unless it's in brackets. Any part
 * where nothing was replaced comes back as the same object.
 *
 * @param root - The math to make replacements in. It isn't changed.
 * @param replacements - Pairs of a symbol and what to put in its place. Both
 * have to be nodes, so use {@link symbol} for the name and {@link toNode} for a
 * plain number.
 *
 * @example
 * ```ts
 * import { add, lambda, substituteAll, symbol, toNode } from "@bamboo-math/structs";
 *
 * substituteAll(add("x", "y"), [
 *   [symbol("x"), toNode(2)],
 *   [symbol("y"), toNode(3)],
 * ]); // 2 + 3
 *
 * // The function's own x becomes x₁, so it isn't confused with the new one.
 * substituteAll(lambda(["x"], add("x", "a")), [[symbol("a"), symbol("x")]]);
 * // x₁ ↦ x₁ + x
 * ```
 *
 * @throws {TypeError} If a replacement would change the variable of a
 * derivative, such as putting 3 in for `x` inside `d/dx x²`, or would put that
 * variable into the derivative. Find the derivative first. The same goes for an
 * integral without bounds, such as `∫ x² dx`: integrate first.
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
 * Replaces a variable everywhere it's used in some math. Putting in 3 for `x`
 * in `x² + x` gives `3² + 3`. It doesn't work out the answer; `evaluateExact`
 * from `@bamboo-math/compute` does. To replace several variables at once, use
 * {@link substituteAll}.
 *
 * Some variables get their values from the math around them, such as `n` in
 * `∑_{n=1}^5 n²`, which the sum runs from 1 to 5. Those are left alone. If what
 * you put in uses the same name, the inner variable is renamed, as
 * {@link substituteAll} shows.
 *
 * @param root - The math to replace the variable in. It isn't changed.
 * @param target - The variable to replace. For one with a subscript, such as
 * `x₁`, pass `symbol("x", 1)` rather than a string.
 * @param value - What to put in its place: a number, a name or any other math.
 *
 * @example
 * ```ts
 * import { add, power, substitute } from "@bamboo-math/structs";
 *
 * substitute(add(power("x", 2), "x"), "x", 3); // 3² + 3
 * ```
 *
 * @throws {TypeError} If it would change the variable of a derivative, such as
 * `x` in `d/dx x²`, or of an integral without bounds, such as `∫ x² dx`, or
 * would put that variable into one. Differentiate or integrate first.
 */
export function substitute(
  root: Node,
  target: SymbolNode | string,
  value: NodeLike,
): Node {
  const s = typeof target === "string" ? symbol(target) : target;
  return substituteAll(root, [[s, toNode(value)]]);
}
