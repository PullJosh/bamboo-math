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
 * A `ConstantName` is the name of a constant, which is a name in math whose
 * meaning never changes. It's how you find one in {@link constants}, as in
 * `constants.pi`, and what's in the `name` field of a {@link Constant}.
 *
 * - Numbers: `"pi"` (π), `"e"` (Euler's number), `"i"` (the imaginary unit) and
 *   `"infinity"` (∞)
 * - Sets of numbers: `"reals"` (ℝ), `"complexes"` (ℂ), `"rationals"` (ℚ),
 *   `"integers"` (ℤ) and `"naturals"` (ℕ)
 * - Trig functions: `"sin"`, `"cos"`, `"tan"`, `"sec"`, `"csc"`, `"cot"`,
 *   `"arcsin"`, `"arccos"` and `"arctan"`
 * - Hyperbolic functions: `"sinh"`, `"cosh"`, `"tanh"`, `"sech"`, `"csch"` and
 *   `"coth"`
 * - Logarithms and powers: `"ln"`, `"log"` (base 10 unless given another) and
 *   `"exp"`
 */
export type ConstantName = keyof typeof knownConstants;

/**
 * A `KnownFunction` is the name of a function that Bamboo understands without
 * being told about it, such as `"sin"` or `"log"`. {@link knownFunctions} lists
 * them all, and {@link isKnownFunction} checks whether a string is one.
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
 * Lists the names of the functions that Bamboo understands without being told
 * about them. They're the trig functions `sin`, `cos`, `tan`, `sec`, `csc`,
 * `cot`, `arcsin`, `arccos` and `arctan`; the hyperbolic functions `sinh`,
 * `cosh`, `tanh`, `sech`, `csch` and `coth`; and `ln`, `log` and `exp`.
 *
 * To use one in math, take it from {@link constants}, as in
 * `call(constants.sin, "x")`. To let people use a function of your own, such as
 * `f`, declare it in a {@link Context}, which says what names stand for.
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
 * Checks whether a name is one of the functions Bamboo understands without
 * being told about it, such as `sin` or `ln`. {@link knownFunctions} lists them
 * all.
 *
 * It returns `false` for a function you've declared yourself, such as `f`, and
 * for constants that aren't functions, such as `pi`.
 *
 * @param name - The name to check. Case matters, so `"Sin"` isn't one.
 *
 * @example
 * ```ts
 * import { call, constants, isKnownFunction } from "@bamboo-math/structs";
 *
 * const name: string = "sin";
 * if (isKnownFunction(name)) call(constants[name], "x"); // sin(x)
 * ```
 */
export function isKnownFunction(name: string): name is KnownFunction {
  return isConstantName(name) && knownConstants[name].category === "function";
}
