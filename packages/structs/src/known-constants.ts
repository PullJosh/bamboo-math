/** What kind of value a known constant is. */
export type ConstantCategory = "number" | "set" | "function";

/** How many arguments a function takes, at least and at most. */
export interface Arity {
  readonly min: number;
  readonly max: number;
}

/** What structs knows about a known constant. */
export interface KnownConstant {
  readonly category: ConstantCategory;
  /** How `toDebugString` writes it. */
  readonly text: string;
  /**
   * For a function, how many arguments it takes, if not exactly one. A
   * logarithm's base is its second argument, so `log` takes one or two.
   */
  readonly arity?: Arity;
}

/**
 * Every known constant, by name: what kind of value it is and how it's
 * written. `ConstantName` and `knownFunctions` come from this table, so a
 * constant is added here and nowhere else.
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
  /** Base 10 when called on one argument; a second argument is the base. */
  log: { category: "function", text: "log", arity: { min: 1, max: 2 } },
  exp: { category: "function", text: "exp" },
} as const satisfies Readonly<Record<string, KnownConstant>>;

/** The name of a known constant. */
export type ConstantName = keyof typeof knownConstants;

/** The name of a known constant that's a function, such as `sin`. */
export type KnownFunction = {
  [N in ConstantName]: (typeof knownConstants)[N]["category"] extends "function"
    ? N
    : never;
}[ConstantName];

/** Every known constant's name, in the table's order. */
export const constantNames = Object.keys(
  knownConstants,
) as readonly ConstantName[];

/** The known constants that are functions, in the table's order. */
export const knownFunctions: readonly KnownFunction[] = constantNames.filter(
  (name): name is KnownFunction => knownConstants[name].category === "function",
);

/** How many arguments a known function takes: one, unless its entry says. */
export function functionArity(name: KnownFunction): Arity {
  const entry: KnownConstant = knownConstants[name];
  return entry.arity ?? { min: 1, max: 1 };
}

/** Whether `name` is the name of a known constant. */
export function isConstantName(name: string): name is ConstantName {
  return Object.hasOwn(knownConstants, name);
}

/** Whether `name` is one of the `knownFunctions`. */
export function isKnownFunction(name: string): name is KnownFunction {
  return isConstantName(name) && knownConstants[name].category === "function";
}
