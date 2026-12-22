import { defineScope, type Reader } from "@bamboo-math/parse";
import type { Context, Node, SymbolNode } from "@bamboo-math/structs";
import type { Bead } from "../strand.js";

/**
 * The names bound by the binders around what's being parsed, such as the
 * index of a sum. The name parselet reads each as a symbol, whatever the
 * context says of it: in `∑_{i=1}^n i²`, `i` isn't the imaginary unit. It
 * ends with the binder, so the `i` after `∑_{i=1}^n i² +` is.
 */
export const boundNames = defineScope<ReadonlySet<string>>(new Set());

/**
 * Calls `parse` with `variable` bound. A name with a subscript is a symbol of
 * its own, so binding `n₁` says nothing about `n`.
 */
export function withBound<Returned>(
  reader: Reader<Bead, Node, Context>,
  variable: SymbolNode,
  parse: () => Returned,
): Returned {
  if (variable.subscript !== undefined) return parse();
  const names = new Set(reader.scope(boundNames)).add(variable.name);
  return reader.withScope(boundNames, names, parse);
}
