/**
 * Describes an operation such as addition: how many arguments it takes, and
 * whether their order and grouping matter. An {@link Apply} names its operation
 * by the `id` here.
 *
 * A definition doesn't say how the operation is written, since that depends on
 * what's being parsed or displayed. The `debug` fields are only for
 * {@link toDebugString}.
 */
export interface OperatorDefinition {
  /** The operation's name, as in an {@link Apply}'s `operator`. */
  readonly id: string;
  /**
   * The fewest and most arguments it takes. Leave out `max` for an operation
   * that takes any number, such as `add`.
   */
  readonly arity: { readonly min: number; readonly max?: number };
  /** Whether its arguments can be reordered. */
  readonly commutative: boolean;
  /**
   * Whether nested applications can be regrouped,
   * as `(a + b) + c` can be `a + (b + c)`.
   */
  readonly associative: boolean;
  /**
   * Where {@link toDebugString} writes the
   * operator: between, before or after its arguments, or as `name(args)`.
   * Left out, it prints as `id(args)`.
   */
  readonly debugNotation?: "infix" | "prefix" | "postfix" | "function";
  /**
   * The symbol {@link toDebugString} prints for
   * the operator. Left out, it prints the id.
   */
  readonly debugSymbol?: string;
  /**
   * How tightly the operator binds in
   * {@link toDebugString}'s output; higher binds tighter. Left out, an
   * infix, prefix or postfix operator puts parentheses around its arguments
   * and gets them wherever it's an argument.
   */
  readonly debugPrecedence?: number;
}

/**
 * Lists definitions of operations, by name. You need one only if your math uses
 * an operation that Bamboo doesn't have, such as `mod`. Put yours in the
 * `operators` of a {@link Context}, which says what the names in some math
 * stand for.
 *
 * Each definition has these fields:
 *
 * - `id` is the operation's name, the same as its key.
 * - `arity` is how many arguments it takes, from `min` to `max`. Leave out
 *   `max` if there's no limit.
 * - `commutative` is `true` if the arguments can be reordered, as in `a + b`.
 * - `associative` is `true` if they can be regrouped, as `(a + b) + c` can.
 * - `debugNotation`, `debugSymbol` and `debugPrecedence` are optional, and only
 *   affect how {@link toDebugString} prints it: where the symbol goes
 *   (`"infix"`, `"prefix"`, `"postfix"` or `"function"`), what it is, and how
 *   tightly it binds. `add` is 50 and `multiply` is 60, and higher is tighter.
 *   Without a notation it prints as `mod(17, 5)`.
 *
 * A definition doesn't teach a math input how to type the operation, or
 * `@bamboo-math/compute` how to work it out.
 *
 * @example
 * ```ts
 * import {
 *   apply,
 *   validate,
 *   type OperatorRegistry,
 * } from "@bamboo-math/structs";
 *
 * const operators: OperatorRegistry = {
 *   mod: {
 *     id: "mod",
 *     arity: { min: 2, max: 2 },
 *     commutative: false,
 *     associative: false,
 *   },
 * };
 *
 * validate(apply("mod", [17, 5]), { operators }); // → []
 * ```
 */
export type OperatorRegistry = Readonly<Record<string, OperatorDefinition>>;

function op(
  id: string,
  debugSymbol: string,
  debugNotation: NonNullable<OperatorDefinition["debugNotation"]>,
  debugPrecedence: number,
  arity: OperatorDefinition["arity"],
  properties: { commutative?: boolean; associative?: boolean } = {},
): OperatorDefinition {
  return {
    id,
    arity,
    commutative: properties.commutative ?? false,
    associative: properties.associative ?? false,
    debugSymbol,
    debugNotation,
    debugPrecedence,
  };
}

const nary = { min: 2 };
const binary = { min: 2, max: 2 };
const unary = { min: 1, max: 1 };
const ac = { commutative: true, associative: true };

/**
 * The definitions of the operators every context
 * knows, by id: arithmetic (`add`, `multiply`, `divide`, `negate`,
 * `plusMinus`, `power`, `root`), `abs`, `sign`, `factorial`, logic (`and`,
 * `or`, `not`) and sets (`union`, `intersection`, `setDifference`).
 */
export const builtinOperators: OperatorRegistry = Object.fromEntries(
  [
    op("or", "∨", "infix", 10, nary, ac),
    op("and", "∧", "infix", 20, nary, ac),
    op("not", "¬", "prefix", 30, unary),
    op("union", "∪", "infix", 40, nary, ac),
    op("intersection", "∩", "infix", 45, nary, ac),
    op("setDifference", "∖", "infix", 40, binary),
    op("add", "+", "infix", 50, nary, ac),
    // ±a, written before its argument like negate. `a ± b` is a sum with a
    // ±b term (structs ADR 0001).
    op("plusMinus", "±", "prefix", 50, unary),
    op("multiply", "*", "infix", 60, nary, ac),
    op("divide", "/", "infix", 60, binary),
    op("negate", "-", "prefix", 70, unary),
    op("power", "^", "infix", 80, binary),
    op("factorial", "!", "postfix", 90, unary),
    // root(radicand, index)
    op("root", "root", "function", 100, binary),
    op("abs", "abs", "function", 100, unary),
    // −1, 0 or 1 as its argument is negative, zero or positive.
    op("sign", "sign", "function", 100, unary),
  ].map((definition) => [definition.id, definition]),
);
