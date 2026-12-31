import { knownFunctions } from "./known-constants.js";
import type { Node, SymbolNode } from "./node.js";
import {
  builtinOperators,
  type OperatorDefinition,
  type OperatorRegistry,
} from "./operators.js";

/**
 * A `Context` says what the names in some math stand for. For example, `f(x)`
 * could be the function `f` used on `x`, or `f` times `x`, and a context
 * settles which. You need one if people should be able to type functions of
 * your own.
 *
 * Every field is optional, and `{}` gives you the usual meanings: `sin`, `ln`
 * and the like are functions, and `e` and `i` are constants. Without anything
 * else declared, every other name is a plain variable.
 *
 * A context isn't stored in the math. You pass it separately, as a math input's
 * `structsContext` option and to a few functions here, such as
 * {@link validate}. To cache something that depends on a context, use
 * {@link contextKey}.
 *
 * @example
 * ```ts
 * import { defaultFunctions, type Context } from "@bamboo-math/structs";
 *
 * // f(x) is a function call, and sin, ln and the rest still work.
 * const context: Context = {
 *   functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }],
 * };
 * ```
 */
export interface Context {
  /**
   * The names that are variables. Each is an object with the `symbol`, such as
   * `symbol("x")`, and optionally its `domain`, the set its values come from,
   * such as `constants.reals`. You don't have to declare variables. Doing so
   * matters for `e` and `i`, which are constants otherwise.
   */
  readonly variables?: readonly VariableDeclaration[];
  /**
   * The names whose subscripts pick out an entry. With `["x"]` here, `x₁` is
   * the first entry of `x`. For any other name, the subscript is part of the
   * name, so `x₁` and `x₂` are two unrelated variables.
   */
  readonly indexed?: readonly string[];
  // Every function name is declared here and nowhere else (root ADR 0002).
  /**
   * The names that are functions, so that `f(x)` is a function call rather than
   * `f` times `x`. Left out, they're the {@link defaultFunctions}, such as
   * `sin` and `ln`. A list here replaces those, so include them to add one of
   * your own:
   * `[...defaultFunctions, { name: "f", parenthesesRequired: true }]`.
   */
  readonly functions?: readonly FunctionDeclaration[];
  /**
   * Which of the letters `e` and `i` are constants (Euler's number and the
   * imaginary unit) rather than ordinary variables. Left out, both are. Pass
   * `[]` for neither. A letter that's listed in `variables` or `functions` is
   * never a constant, whatever this says.
   */
  readonly constants?: readonly LetterConstant[];
  /**
   * Operations that you've defined yourself, such as `mod`, by name. Each one's
   * definition has its name again as `id`, how many arguments it takes, and
   * whether their order and grouping matter. See {@link OperatorRegistry} for
   * an example. One with the name of a built-in operation replaces it.
   */
  readonly operators?: OperatorRegistry;
}

/**
 * A `FunctionDeclaration` says that a name is a function, so that `f(x)` means
 * "f of x" rather than f times x. You list these in the `functions` of a
 * {@link Context}, which says what the names in some math stand for.
 */
export interface FunctionDeclaration {
  /**
   * The function's name, such as `"f"` or `"sin"`. A built-in name such as
   * `"sin"` stands for the function everyone knows, and any other name is a
   * function of your own.
   */
  readonly name: string;
  /**
   * Whether the function has to be written with parentheses. For `f` this is
   * usually `true`, so `f x` is still f times x. It's `false` for functions
   * such as `sin`, which people also write as `sin x`.
   */
  readonly parenthesesRequired: boolean;
}

/**
 * Lists the functions that work when you haven't chosen any yourself, such as
 * `sin`, `ln` and `log`. They're all of the {@link knownFunctions}, and none of
 * them needs parentheses, so `sin x` works as well as `sin(x)`.
 *
 * You need this when you add a function of your own. The `functions` in a
 * {@link Context} (which says what names stand for) replace the defaults, so
 * include these to keep them.
 *
 * @example
 * ```ts
 * import { defaultFunctions, type Context } from "@bamboo-math/structs";
 *
 * const context: Context = {
 *   functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }],
 * };
 * ```
 */
export const defaultFunctions: readonly FunctionDeclaration[] =
  knownFunctions.map((name) => ({ name, parenthesesRequired: false }));

/**
 * Lists the names that count as functions, such as `sin` or `f`, for a given
 * {@link Context}. It returns the context's own `functions` if it has any
 * listed, and the {@link defaultFunctions} if it doesn't.
 *
 * It's useful if you write your own code to turn text into math, or to display
 * it. Most apps don't need it.
 *
 * @param context - The context, which says what the names in some math stand
 * for.
 */
export function functionsOf(
  context: Context = {},
): readonly FunctionDeclaration[] {
  return context.functions ?? defaultFunctions;
}

/**
 * Names a letter that's usually a constant but could also be a variable: `"e"`
 * for Euler's number, about 2.718, or `"i"` for the imaginary unit, √−1. You
 * choose which of them are constants with the `constants` of a {@link Context}.
 */
export type LetterConstant = "e" | "i";

/** The letters that are constants when a context doesn't say. */
const defaultLetterConstants: readonly LetterConstant[] = ["e", "i"];

/**
 * Checks whether a letter means a constant rather than an ordinary variable.
 * Only `e` (Euler's number) and `i` (the imaginary unit) can, and by default
 * both do.
 *
 * A {@link Context} can change that. A letter isn't a constant if the context
 * leaves it out of its `constants`, or lists it as a variable or a function.
 *
 * You'd use this when writing your own code to turn text into math. Bamboo's
 * own parser already does.
 *
 * @param letter - The letter to check, such as `"e"`.
 * @param context - What the names in the math stand for. Leave it out for the
 * usual meanings.
 *
 * @example
 * ```ts
 * import { isLetterConstant, symbol } from "@bamboo-math/structs";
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
 * Declares a variable in a {@link Context}, with the set its values come from
 * if that's known.
 */
export interface VariableDeclaration {
  /** The variable, with its subscript if it has one. */
  readonly symbol: SymbolNode;
  /** The set its values come from, such as `constants.reals` or an interval. */
  readonly domain?: Node;
}

/**
 * Looks up the facts about an operation, such as how many arguments it takes
 * and whether their order matters. For `"add"`, it says that a sum takes two or
 * more arguments and can be reordered.
 *
 * It's for code that handles any operation, including ones you've defined
 * yourself.
 *
 * @param id - The operation's name, as in the `operator` field of an
 * {@link Apply} (an operation on other math), such as `"add"`.
 * @param context - Where to find operations you've defined. Leave it out for
 * only the ones that come with Bamboo. If both define the same name, the
 * context's wins.
 *
 * @returns The definition, or `undefined` if there's no such operation. Its
 * `arity` holds the fewest arguments (`min`) and the most (`max`, missing if
 * there's no limit). `commutative` says whether they can be reordered, and
 * `associative` whether they can be regrouped, as `(a + b) + c` can. Fields
 * starting with `debug` only affect {@link toDebugString}.
 *
 * @example
 * ```ts
 * import { operatorDefinition } from "@bamboo-math/structs";
 *
 * operatorDefinition("add")?.commutative; // → true
 * operatorDefinition("divide")?.arity; // → { min: 2, max: 2 }
 * ```
 */
export function operatorDefinition(
  id: string,
  context: Context = {},
): OperatorDefinition | undefined {
  return context.operators?.[id] ?? builtinOperators[id];
}
