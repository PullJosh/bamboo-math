import type { Context } from "./context.js";
import type { Node, SymbolNode } from "./node.js";
import { toDebugString } from "./print.js";

/**
 * A string that is the same for two trees exactly when they are `equals`:
 * style is left out, key order doesn't matter, and an undefined field is the
 * same as a missing one. Use it to compare or memoize trees by structure.
 */
export function keyOf(node: Node): string {
  return canonical(node, true);
}

/**
 * A string that is the same for two contexts exactly when they say the same
 * things, built as `keyOf` builds a tree's: the nodes in it are keyed with
 * `keyOf`, so their style is left out, key order doesn't matter, and an
 * undefined field is the same as a missing one. Use it to memoize by
 * context, as the input's parse cache does, so equal contexts built
 * separately share results.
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
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonical(v, dropStyle)).join(",")}]`;
  }
  if (typeof value === "object" && value !== null) {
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
  return JSON.stringify(value);
}

/**
 * The name a symbol goes by in a lookup such as a scope: its name, with a
 * subscript after an underscore as its debug string, so `x₁` is `"x_1"`.
 */
export function symbolKey(symbol: SymbolNode): string {
  return symbol.subscript
    ? `${symbol.name}_${toDebugString(symbol.subscript)}`
    : symbol.name;
}
