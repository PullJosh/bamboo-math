import type { Node, SymbolNode } from "./node.js";
import {
  builtinOperators,
  type OperatorDefinition,
  type OperatorRegistry,
} from "./operators.js";

/**
 * What surrounding information says about the symbols in a tree. Passed
 * alongside nodes, never stored in them, so the same tree means the same thing
 * wherever it came from.
 */
export interface Context {
  /** Free variables and what they range over. */
  readonly variables?: readonly VariableDeclaration[];
  /**
   * Names whose subscripts are indices into the symbol (`x_1` is `x[1]`). For
   * any other name, a subscript is part of the name (`x_1` is its own variable).
   */
  readonly indexed?: readonly string[];
  /** Symbols that name functions, so `f(x)` is a call rather than `f·x`. */
  readonly functions?: readonly SymbolNode[];
  /** Operators beyond the built-ins. These override built-ins with the same id. */
  readonly operators?: OperatorRegistry;
}

export interface VariableDeclaration {
  readonly symbol: SymbolNode;
  /** The set it ranges over, e.g. the constant `reals`. */
  readonly domain?: Node;
}

/** The definition of an operator id, from the context or the built-ins. */
export function operatorDefinition(
  id: string,
  context: Context = {},
): OperatorDefinition | undefined {
  return context.operators?.[id] ?? builtinOperators[id];
}
