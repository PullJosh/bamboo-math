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
  /**
   * The letters that name a constant rather than a symbol: `e` for Euler's
   * number and `i` for the imaginary unit. By default both. A letter declared
   * in `variables` or `functions` is never a constant: declaring it says what
   * it is, as `i` as an index or `e` as an eccentricity. See
   * `isLetterConstant`.
   */
  readonly constants?: readonly LetterConstant[];
  /** Operators beyond the built-ins. These override built-ins with the same id. */
  readonly operators?: OperatorRegistry;
}

/**
 * The constants written as a single letter, which could just as well be a
 * symbol: Euler's number and the imaginary unit. Every other constant is
 * written unambiguously, such as `π`, `∞` or `sin`.
 */
export type LetterConstant = "e" | "i";

/** The letters that are constants when a context doesn't say. */
export const defaultLetterConstants: readonly LetterConstant[] = ["e", "i"];

/**
 * Whether `letter`, written on its own, is a constant in `context` rather
 * than a symbol: it's one of the context's `constants` (by default `e` and `i`),
 * and no variable or function in the context is named by it.
 */
export function isLetterConstant(
  letter: string,
  context: Context = {},
): letter is LetterConstant {
  const constants: readonly string[] =
    context.constants ?? defaultLetterConstants;
  if (!constants.includes(letter)) return false;
  const declared = [
    ...(context.variables ?? []).map(({ symbol }) => symbol),
    ...(context.functions ?? []),
  ];
  return !declared.some(
    (symbol) => symbol.name === letter && symbol.subscript === undefined,
  );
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
