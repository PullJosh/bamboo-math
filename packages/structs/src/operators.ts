/**
 * AI-GENERATED DESCRIPTION: What an operator means: how many arguments it
 * takes and whether it's commutative and associative. {@link Apply} nodes
 * name an operator by its `id`.
 *
 * A definition doesn't say how the operator is written, since that depends
 * on the notation being parsed. The `debug` fields are only for
 * {@link toDebugString}.
 */
export interface OperatorDefinition {
  /** AI-GENERATED DESCRIPTION: The id that {@link Apply} nodes use. */
  readonly id: string;
  /**
   * AI-GENERATED DESCRIPTION: The fewest and most arguments it takes. Leave
   * out `max` for an operator that takes any number, such as `add`.
   */
  readonly arity: { readonly min: number; readonly max?: number };
  /** AI-GENERATED DESCRIPTION: Whether its arguments can be reordered. */
  readonly commutative: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Whether nested applications can be regrouped,
   * as `(a + b) + c` can be `a + (b + c)`.
   */
  readonly associative: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Where {@link toDebugString} writes the
   * operator: between, before or after its arguments, or as `name(args)`.
   * Left out, it prints as `id(args)`.
   */
  readonly debugNotation?: "infix" | "prefix" | "postfix" | "function";
  /**
   * AI-GENERATED DESCRIPTION: The symbol {@link toDebugString} prints for
   * the operator. Left out, it prints the id.
   */
  readonly debugSymbol?: string;
  /**
   * AI-GENERATED DESCRIPTION: How tightly the operator binds in
   * {@link toDebugString}'s output; higher binds tighter. Left out, an
   * infix, prefix or postfix operator puts parentheses around its arguments
   * and gets them wherever it's an argument.
   */
  readonly debugPrecedence?: number;
}

/**
 * AI-GENERATED DESCRIPTION: {@link OperatorDefinition}s by operator id, as
 * in a context's `operators`.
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
 * AI-GENERATED DESCRIPTION: The definitions of the operators every context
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
