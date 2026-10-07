/** The definition of an operator that `Apply` nodes refer to by id. */
export interface OperatorDefinition {
  readonly id: string;
  /** How many arguments it takes. `max` is omitted for any number. */
  readonly arity: { readonly min: number; readonly max?: number };
  readonly commutative: boolean;
  readonly associative: boolean;
  /** How it is written: between, before, or after its arguments, or as `name(…)`. */
  readonly notation: "infix" | "prefix" | "postfix" | "function";
  /** The symbol used when printing. */
  readonly symbol: string;
  /** Higher binds tighter. Used only for printing. */
  readonly precedence: number;
}

/** Operator definitions by id. */
export type OperatorRegistry = Readonly<Record<string, OperatorDefinition>>;

function op(
  id: string,
  symbol: string,
  notation: OperatorDefinition["notation"],
  precedence: number,
  arity: OperatorDefinition["arity"],
  properties: { commutative?: boolean; associative?: boolean } = {},
): OperatorDefinition {
  return {
    id,
    symbol,
    notation,
    precedence,
    arity,
    commutative: properties.commutative ?? false,
    associative: properties.associative ?? false,
  };
}

const nary = { min: 2 };
const binary = { min: 2, max: 2 };
const unary = { min: 1, max: 1 };
const ac = { commutative: true, associative: true };

/** The operators every context knows. */
export const builtinOperators: OperatorRegistry = Object.fromEntries(
  [
    op("or", "or", "infix", 10, nary, ac),
    op("and", "and", "infix", 20, nary, ac),
    op("not", "not ", "prefix", 30, unary),
    op("union", "∪", "infix", 40, nary, ac),
    op("intersection", "∩", "infix", 45, nary, ac),
    op("setDifference", "∖", "infix", 40, binary),
    op("add", "+", "infix", 50, nary, ac),
    op("subtract", "-", "infix", 50, binary),
    // ±a or a ± b. With one argument it is written before it, like negate.
    op("plusMinus", "±", "infix", 50, { min: 1, max: 2 }),
    op("multiply", "*", "infix", 60, nary, ac),
    op("divide", "/", "infix", 60, binary),
    op("negate", "-", "prefix", 70, unary),
    op("power", "^", "infix", 80, binary),
    op("factorial", "!", "postfix", 90, unary),
    // root(radicand, index)
    op("root", "root", "function", 100, binary),
    op("abs", "abs", "function", 100, unary),
  ].map((definition) => [definition.id, definition]),
);
