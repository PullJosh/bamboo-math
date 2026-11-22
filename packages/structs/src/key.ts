import type { Node, SymbolNode } from "./node.js";
import { toDebugString } from "./print.js";

/**
 * A string that is the same for two trees exactly when they are `equals`:
 * style is left out, key order doesn't matter, and an undefined field is the
 * same as a missing one. Use it to compare or memoize trees by structure.
 */
export function keyOf(node: Node): string {
  return canonical(node);
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    const fields = Object.keys(record)
      .filter((key) => key !== "style" && record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`);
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
