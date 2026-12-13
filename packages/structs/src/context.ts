import { knownFunctions } from "./known-constants.js";
import type { Node, SymbolNode } from "./node.js";
import {
  builtinOperators,
  type OperatorDefinition,
  type OperatorRegistry,
} from "./operators.js";

/**
 * What the symbols in a tree mean: which are
 * variables, which names are functions, which letters are constants, and
 * which operators exist beyond the built-ins. A context is passed alongside
 * nodes and never stored in them. Every field is optional, and `{}` is the
 * default context.
 *
 * Compare or memoize contexts with {@link contextKey}.
 */
export interface Context {
  /**
   * The variables, each with the set it ranges
   * over if known.
   */
  readonly variables?: readonly VariableDeclaration[];
  /**
   * The names whose subscripts are indices, so
   * `x₁` is the first entry of `x`. For any other name, a subscript is part
   * of the name and `x₁` is a variable of its own.
   */
  readonly indexed?: readonly string[];
  // Every function name is declared here and nowhere else (root ADR 0002).
  /**
   * The names that are functions, so that `f(x)` is
   * read as a call rather than `f · x`. Left out, the functions are
   * {@link defaultFunctions}. Giving a list replaces the defaults, so spread
   * them in to add one:
   * `[...defaultFunctions, { name: "f", parenthesesRequired: true }]`.
   */
  readonly functions?: readonly FunctionDeclaration[];
  /**
   * Which of the letters `e` and `i` stand for the
   * constants (Euler's number and the imaginary unit) rather than symbols.
   * Left out, both do. A letter declared in `variables` or `functions` is
   * never a constant, whatever this says. See {@link isLetterConstant}.
   */
  readonly constants?: readonly LetterConstant[];
  /**
   * Operators beyond the built-in ones, by id. One
   * with the same id as a built-in replaces it.
   */
  readonly operators?: OperatorRegistry;
}

/**
 * A name that's a function in a {@link Context},
 * and whether it needs parentheses around its argument.
 */
export interface FunctionDeclaration {
  /**
   * The function's name, such as `"f"` or
   * `"sin"`. The name of a known function, such as `sin`, stands for that
   * known constant. Any other name stands for the symbol with that name.
   */
  readonly name: string;
  /**
   * `true` if the function is only called with
   * parentheses, so `f x` is a product. `false` if it can also be called
   * without them, as in `sin x`.
   */
  readonly parenthesesRequired: boolean;
}

/**
 * The functions of a context that doesn't list
 * any: every one of the {@link knownFunctions}, none of which require
 * parentheses.
 */
export const defaultFunctions: readonly FunctionDeclaration[] =
  knownFunctions.map((name) => ({ name, parenthesesRequired: false }));

/**
 * The functions declared in `context`: its
 * `functions`, or {@link defaultFunctions} if it doesn't list any.
 */
export function functionsOf(
  context: Context = {},
): readonly FunctionDeclaration[] {
  return context.functions ?? defaultFunctions;
}

/**
 * A constant written as a single letter that
 * could also be a symbol: `"e"` for Euler's number or `"i"` for the
 * imaginary unit. A {@link Context} says which of them are constants.
 */
export type LetterConstant = "e" | "i";

/** The letters that are constants when a context doesn't say. */
const defaultLetterConstants: readonly LetterConstant[] = ["e", "i"];

/**
 * Whether `letter`, written on its own, stands for
 * a constant in `context` rather than a symbol. It does when it's one of the
 * context's `constants` (by default `e` and `i`) and no variable or function
 * in the context has that name.
 *
 * @example
 * ```ts
 * import { isLetterConstant, symbol } from "@math-libraries/structs";
 *
 * isLetterConstant("e"); // → true
 * isLetterConstant("e", { variables: [{ symbol: symbol("e") }] }); // → false
 * ```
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

/**
 * A variable in a {@link Context}, and the set it
 * ranges over if known.
 */
export interface VariableDeclaration {
  /** The variable, with its subscript if any. */
  readonly symbol: SymbolNode;
  /**
   * The set it ranges over, such as
   * `constants.reals` or an interval.
   */
  readonly domain?: Node;
}

/**
 * The definition of the operator `id`: the
 * context's own if it has one, otherwise the built-in. Returns `undefined`
 * for an id neither defines.
 */
export function operatorDefinition(
  id: string,
  context: Context = {},
): OperatorDefinition | undefined {
  return context.operators?.[id] ?? builtinOperators[id];
}
