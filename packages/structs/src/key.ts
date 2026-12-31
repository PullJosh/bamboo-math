import type { Context } from "./context.js";
import type { Node, SymbolNode } from "./node.js";
import { toDebugString } from "./print.js";

/**
 * Turns some math into a string that you can use as a key, for example in a
 * `Map`. Two pieces of math get the same key exactly when {@link equals} says
 * they're the same. How they were written doesn't matter, so ½ and 0.5 share a
 * key.
 *
 * Use it to remove duplicates, or to remember results you've already worked
 * out. The string isn't meant to be read or saved, since its format may change.
 * To see what some math says, use {@link toDebugString}.
 *
 * @param node - The math to make a key for.
 *
 * @example
 * ```ts
 * import { decimal, fraction, keyOf, type Node } from "@bamboo-math/structs";
 *
 * const seen = new Map<string, Node>();
 * for (const node of [decimal("0.5"), fraction(1, 2)]) {
 *   seen.set(keyOf(node), node);
 * }
 * seen.size; // → 1
 * ```
 */
export function keyOf(node: Node): string {
  return canonical(node, true);
}

/**
 * Turns a {@link Context} into a string that you can use as a key. A context
 * says what the names in some math stand for, so a result that depends on one
 * has to be cached under both. Use this for the context and {@link keyOf} for
 * the math.
 *
 * Two contexts get the same key when they say the same things. The order of
 * fields doesn't matter, but the order of lists does: declaring `f` then `g`
 * gives a different key from `g` then `f`. How any math in the context was
 * written is ignored.
 *
 * The string isn't meant to be read or saved, since its format may change.
 *
 * @param context - The context to make a key for.
 */
export function contextKey(context: Context): string {
  const variables = context.variables?.map(({ symbol, domain }) => ({
    symbol: keyOf(symbol),
    domain: domain && keyOf(domain),
  }));
  return canonical({ ...context, variables }, false);
}

/**
 * `value` as a string that doesn't depend on key order or undefined fields,
 * leaving out every `style` field if `dropStyle`, as for a node.
 */
function canonical(value: unknown, dropStyle: boolean): string {
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  // Trees are never changed once built, so each part's key is worked out
  // once: keying a tree whose parts were keyed before is quick.
  const cache = dropStyle ? nodeKeys : undefined;
  const known = cache?.get(value);
  if (known !== undefined) return known;
  const key = canonicalAnew(value, dropStyle);
  cache?.set(value, key);
  return key;
}

/** The keys of trees and their parts, style left out, as worked out. */
const nodeKeys = new WeakMap<object, string>();

/** {@link canonical}, for an object or array not keyed before. */
function canonicalAnew(value: object, dropStyle: boolean): string {
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonical(v, dropStyle)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const fields = Object.keys(record)
    .filter(
      (key) => !(dropStyle && key === "style") && record[key] !== undefined,
    )
    .sort()
    .map(
      (key) => `${JSON.stringify(key)}:${canonical(record[key], dropStyle)}`,
    );
  return `{${fields.join(",")}}`;
}

/**
 * Turns a symbol into a plain string, for looking it up in an object or a
 * `Map`. The symbol `x` is `"x"`, and `x₁` is `"x_1"`.
 *
 * This is how variables are named when you give them values in
 * `@bamboo-math/compute`: the value of `x₁` goes under `"x_1"`.
 *
 * @param symbol - The symbol, which is a letter or name such as `x`.
 */
export function symbolKey(symbol: SymbolNode): string {
  return symbol.subscript
    ? `${symbol.name}_${toDebugString(symbol.subscript)}`
    : symbol.name;
}
