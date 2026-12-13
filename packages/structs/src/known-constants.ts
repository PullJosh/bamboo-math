/**
 * What kind of value a known constant is: a
 * number such as π, a set such as ℝ, or a function such as sin.
 */
export type ConstantCategory = "number" | "set" | "function";

/**
 * The fewest and most arguments a known function
 * takes.
 */
export interface Arity {
  /** The fewest arguments it takes. */
  readonly min: number;
  /** The most arguments it takes. */
  readonly max: number;
}

/**
 * An entry in {@link knownConstants}: what kind of
 * value the constant is, and for a function, how many arguments it takes.
 */
export interface KnownConstant {
  /** Whether it's a number, a set or a function. */
  readonly category: ConstantCategory;
  /**
   * How {@link toDebugString} writes it, such as
   * `"π"` or `"ℝ"`.
   */
  readonly text: string;
  /**
   * For a function that doesn't take exactly one
   * argument, how many it takes. Only `log` has one: it takes one or two,
   * since its base is its second argument.
   */
  readonly arity?: Arity;
}

// `ConstantName` and `knownFunctions` come from this table, so a constant is
// added here and nowhere else.

/**
 * The table of every known constant, by name: the
 * numbers π, e, i and ∞, the number sets ℝ, ℂ, ℚ, ℤ and ℕ, and the built-in
 * functions such as sin and ln. Its keys are the {@link ConstantName}s.
 */
export const knownConstants = {
  pi: { category: "number", text: "π" },
  e: { category: "number", text: "e" },
  i: { category: "number", text: "i" },
  infinity: { category: "number", text: "∞" },
  reals: { category: "set", text: "ℝ" },
  complexes: { category: "set", text: "ℂ" },
  rationals: { category: "set", text: "ℚ" },
  integers: { category: "set", text: "ℤ" },
  naturals: { category: "set", text: "ℕ" },
  sin: { category: "function", text: "sin" },
  cos: { category: "function", text: "cos" },
  tan: { category: "function", text: "tan" },
  sec: { category: "function", text: "sec" },
  csc: { category: "function", text: "csc" },
  cot: { category: "function", text: "cot" },
  arcsin: { category: "function", text: "arcsin" },
  arccos: { category: "function", text: "arccos" },
  arctan: { category: "function", text: "arctan" },
  sinh: { category: "function", text: "sinh" },
  cosh: { category: "function", text: "cosh" },
  tanh: { category: "function", text: "tanh" },
  sech: { category: "function", text: "sech" },
  csch: { category: "function", text: "csch" },
  coth: { category: "function", text: "coth" },
  ln: { category: "function", text: "ln" },
  // Base 10 when called on one argument; a second argument is the base.
  log: { category: "function", text: "log", arity: { min: 1, max: 2 } },
  exp: { category: "function", text: "exp" },
} as const satisfies Readonly<Record<string, KnownConstant>>;

/**
 * The name of a known constant, such as `"pi"`,
 * `"reals"` or `"sin"`.
 */
export type ConstantName = keyof typeof knownConstants;

/**
 * The name of a known constant that's a function,
 * such as `"sin"` or `"log"`.
 */
export type KnownFunction = {
  [N in ConstantName]: (typeof knownConstants)[N]["category"] extends "function"
    ? N
    : never;
}[ConstantName];

/**
 * Every {@link ConstantName}, in the order of
 * {@link knownConstants}.
 */
export const constantNames = Object.keys(
  knownConstants,
) as readonly ConstantName[];

/**
 * The names of the known constants that are
 * functions, such as `"sin"` and `"log"`.
 */
export const knownFunctions: readonly KnownFunction[] = constantNames.filter(
  (name): name is KnownFunction => knownConstants[name].category === "function",
);

/** How many arguments a known function takes: one, unless its entry says. */
export function functionArity(name: KnownFunction): Arity {
  const entry: KnownConstant = knownConstants[name];
  return entry.arity ?? { min: 1, max: 1 };
}

/** Whether `name` is the name of a known constant. */
function isConstantName(name: string): name is ConstantName {
  return Object.hasOwn(knownConstants, name);
}

/**
 * Whether `name` is one of the
 * {@link knownFunctions}, such as `"sin"`.
 */
export function isKnownFunction(name: string): name is KnownFunction {
  return isConstantName(name) && knownConstants[name].category === "function";
}
