import type { Context } from "./context.js";
import type { Node, SymbolNode } from "./node.js";
import { toDebugString } from "./print.js";

/**
 * A string that two trees share exactly when they
 * are {@link equals}. Use it as a `Map` key to memoize or deduplicate trees.
 * Style is left out, and the order of an object's fields doesn't matter.
 *
 * The string's format isn't part of the API; only compare keys with each
 * other.
 */
export function keyOf(node: Node): string {
  return canonical(node, true);
}

/**
 * A string that two contexts share exactly when
 * they say the same things, for memoizing work that depends on a
 * {@link Context}. Nodes in the context are keyed as {@link keyOf} keys them,
 * so their style is left out, and the order of fields doesn't matter. The
 * order of lists does.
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
 * A string naming `symbol`, for looking it up in a
 * table such as a parser's scope: its name, followed by an underscore and
 * its subscript if it has one. `x₁` is `"x_1"`.
 */
export function symbolKey(symbol: SymbolNode): string {
  return symbol.subscript
    ? `${symbol.name}_${toDebugString(symbol.subscript)}`
    : symbol.name;
}
