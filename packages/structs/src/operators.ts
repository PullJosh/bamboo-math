/**
 * The definition of an operator that `Apply` nodes refer to by id. It says
 * what the operator means. How it's written (binding power and spelling)
 * belongs to each way of writing math, so the only spelling here is optional,
 * for `toDebugString`.
 */
export interface OperatorDefinition {
  readonly id: string;
  /** How many arguments it takes. `max` is omitted for any number. */
  readonly arity: { readonly min: number; readonly max?: number };
  readonly commutative: boolean;
  readonly associative: boolean;
  /**
   * For `toDebugString` only: written between, before, or after its
   * arguments, or as `name(…)`. Without it, the operator prints as `id(args)`.
   */
  readonly debugNotation?: "infix" | "prefix" | "postfix" | "function";
  /** For `toDebugString` only: the symbol it prints with, instead of its id. */
  readonly debugSymbol?: string;
  /**
   * For `toDebugString` only: higher binds tighter. Without it, an infix,
   * prefix, or postfix operator parenthesizes its arguments and is
   * parenthesized wherever it's an argument.
   */
  readonly debugPrecedence?: number;
}

/** Operator definitions by id. */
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

/** The operators every context knows. */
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
