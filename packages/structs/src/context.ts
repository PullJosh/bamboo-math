import { knownFunctions } from "./known-constants.js";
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
  /**
   * The names that are functions, so `f(x)` is a call rather than `f·x`, and
   * `sin x` calls `sin`. By default, the `knownFunctions`, called with or
   * without parentheses (`defaultFunctions`). Giving `functions` replaces
   * them, so a context that adds `f` spreads them in:
   * `[...defaultFunctions, { name: "f", parenthesesRequired: true }]`.
   *
   * Every function name is declared here and nowhere else (root ADR 0002):
   * parsing reads them, and so do the input's run readers and chunk keys,
   * which find them in runs of letters as one name.
   */
  readonly functions?: readonly FunctionDeclaration[];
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

/** A name that's a function in a context. */
export interface FunctionDeclaration {
  /**
   * The function's name, such as `f` or `sin`. A known function's name calls
   * its known constant; any other calls the symbol of that name.
   */
  readonly name: string;
  /**
   * Whether it's called only with parentheses, as `f(x)`, so `f x` is a
   * product. When it isn't, it also takes an argument without them, as
   * `sin x`.
   */
  readonly parenthesesRequired: boolean;
}

/**
 * The functions when a context doesn't say: the `knownFunctions`, called
 * with or without parentheses.
 */
export const defaultFunctions: readonly FunctionDeclaration[] =
  knownFunctions.map((name) => ({ name, parenthesesRequired: false }));

/** The functions in `context`: its `functions`, or `defaultFunctions`. */
export function functionsOf(
  context: Context = {},
): readonly FunctionDeclaration[] {
  return context.functions ?? defaultFunctions;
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
  const variable = (context.variables ?? []).some(
    ({ symbol }) => symbol.name === letter && symbol.subscript === undefined,
  );
  const fn = functionsOf(context).some(({ name }) => name === letter);
  return !variable && !fn;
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
