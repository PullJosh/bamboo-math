import {
  toDebugString,
  type Node,
  type SymbolNode,
} from "@math-libraries/structs";

/**
 * What symbols stand for when evaluating, by name. A value is a number, or a
 * node evaluated in the same scope: an expression for a symbol (`a` is
 * `2b`), or a lambda for a function (`f` is `x ↦ x²`). A symbol with a
 * subscript is named with an underscore and its subscript's debug string,
 * so `x₁` is `"x_1"`.
 */
export type Scope = Readonly<Record<string, number | Node>>;

/** The name a symbol has in a scope. */
export function scopeName(symbol: SymbolNode): string {
  return symbol.subscript
    ? `${symbol.name}_${toDebugString(symbol.subscript)}`
    : symbol.name;
}
