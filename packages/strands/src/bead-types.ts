import type { StandardSchemaV1 } from "@standard-schema/spec";
import { defineBeadType } from "./bead-type.js";
import { col, colArray, grid, optional, row, slot } from "./layout.js";

// The package's built-in bead types. They are defined with the same public
// `defineBeadType` bead type authors use. Their properties schemas are written
// by hand so the package doesn't depend on a validation library.

/**
 * A Standard Schema for an object whose properties each pass a check. Each
 * check returns an issue message, or `undefined` if the value is fine.
 */
function objectSchema<T extends Record<string, unknown>>(checks: {
  [K in keyof T]: (value: unknown) => string | undefined;
}): StandardSchemaV1<unknown, T> {
  return {
    "~standard": {
      version: 1,
      vendor: "@bamboo-math/input",
      validate(value) {
        if (typeof value !== "object" || value === null) {
          return { issues: [{ message: "Expected an object" }] };
        }
        const record = value as Record<string, unknown>;
        const issues: StandardSchemaV1.Issue[] = [];
        for (const key of Object.keys(checks)) {
          const message = checks[key]!(record[key]);
          if (message !== undefined) issues.push({ message, path: [key] });
        }
        if (issues.length > 0) return { issues };
        const output = Object.fromEntries(
          Object.keys(checks).map((key) => [key, record[key]]),
        );
        return { value: output as T };
      },
    },
  };
}

const isString = (value: unknown) =>
  typeof value === "string" ? undefined : "Expected a string";

const isOneOf =
  <const Options extends readonly string[]>(options: Options) =>
  (value: unknown) =>
    options.includes(value as string)
      ? undefined
      : `Expected one of ${options.map((o) => JSON.stringify(o)).join(", ")}`;

/**
 * A `char` bead holds one typed character, such as a letter, a digit, an
 * operator or a bracket. Most typed math is made of these: `x+1` is three of
 * them.
 *
 * Pass `char` to {@link bead} to make one, with the character as its `value`.
 * To turn a whole string into `char` beads, use {@link chars}.
 *
 * @example
 * ```ts
 * import { bead, char } from "@bamboo-math/strands";
 *
 * const x = bead(char, { value: "x" });
 * ```
 */
export const char = defineBeadType({
  name: "char",
  properties: objectSchema<{ value: string }>({ value: isString }),
});

/**
 * A `fraction` bead is a fraction in typed math, with one place for the
 * `numerator` and one for the `denominator`. Pass `fraction` to {@link bead} to
 * make one in code.
 *
 * Either part can be empty, as it is just after someone types `/` in a math
 * input.
 *
 * @example
 * ```ts
 * import { bead, chars, fraction } from "@bamboo-math/strands";
 *
 * // (x+1)/2
 * const half = bead(fraction, {}, {
 *   numerator: chars("x+1"),
 *   denominator: chars("2"),
 * });
 * ```
 */
export const fraction = defineBeadType({
  name: "fraction",
  layout: col(slot("numerator"), slot("denominator")),
});

/**
 * A `subsup` bead is a superscript, a subscript, or both at once, such as the
 * raised 2 in x². The raised part is called `sup` and the lowered part `sub`. A
 * part that's left out is `null`.
 *
 * The bead holds only the scripts. What they belong to is the bead just before
 * it, so x² is two beads in a row: an `x`, then a `subsup`.
 *
 * When a bead has both, keyboard navigation and screen readers take the
 * subscript first.
 *
 * @example
 * ```ts
 * import { bead, chars, subsup } from "@bamboo-math/strands";
 *
 * // x²
 * const xSquared = [...chars("x"), bead(subsup, {}, { sup: chars("2") })];
 * ```
 */
export const subsup = defineBeadType({
  name: "subsup",
  layout: col({ readFrom: "bottom" }, optional("sup"), optional("sub")),
});

/**
 * A `radical` bead is a root in typed math, such as √x or ∛8. What's under the
 * root sign goes in `radicand`. The small number that says which root it is
 * goes in `index`; leave it out for a square root.
 *
 * @example
 * ```ts
 * import { bead, chars, radical } from "@bamboo-math/strands";
 *
 * const squareRoot = bead(radical, {}, { radicand: chars("x") });
 *
 * const cubeRoot = bead(radical, {}, {
 *   index: chars("3"),
 *   radicand: chars("8"),
 * });
 * ```
 */
export const radical = defineBeadType({
  name: "radical",
  layout: row(optional("index"), slot("radicand")),
});

/**
 * A `matrix` bead is a matrix in typed math: a grid of cells, each holding math
 * of its own. A math input draws square brackets around it, so you don't add
 * bracket characters yourself.
 *
 * The cells are in `cells`, an array of rows. Each cell is an object whose
 * `entry` is the math in it. A new matrix has one empty cell unless you give it
 * more.
 *
 * @example
 * ```ts
 * import { bead, chars, matrix } from "@bamboo-math/strands";
 *
 * // The 2 × 2 identity matrix
 * const identity = bead(matrix, {}, {
 *   cells: [
 *     [{ entry: chars("1") }, { entry: chars("0") }],
 *     [{ entry: chars("0") }, { entry: chars("1") }],
 *   ],
 * });
 * ```
 */
export const matrix = defineBeadType({
  name: "matrix",
  layout: grid("cells", slot("entry")),
});

/**
 * A `sum` bead is the ∑ sign of a summation, together with what's written above
 * and below it. In the sum of n from 1 to 5, `lower` holds `n=1` and `upper`
 * holds `5`.
 *
 * What's being added isn't part of the bead. It's the beads that come after it,
 * just as you'd type it. Both limits are optional, and one that's left out is
 * `null`.
 *
 * @example
 * ```ts
 * import { bead, chars, sum } from "@bamboo-math/strands";
 *
 * // The sum of n, for n from 1 to 5
 * const strand = [
 *   bead(sum, {}, { lower: chars("n=1"), upper: chars("5") }),
 *   ...chars("n"),
 * ];
 * ```
 */
export const sum = defineBeadType({
  name: "sum",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

/**
 * A `product` bead is the ∏ sign, which multiplies a series of values the way ∑
 * adds them. It also holds what's written below the sign, such as `n=1`, in
 * `lower`, and what's above it, such as `5`, in `upper`.
 *
 * What's being multiplied isn't part of the bead: it's the beads that come
 * after it. Both limits are optional, and one that's left out is `null`.
 *
 * @example
 * ```ts
 * import { bead, chars, product } from "@bamboo-math/strands";
 *
 * // n multiplied together for n from 1 to 5
 * const strand = [
 *   bead(product, {}, { lower: chars("n=1"), upper: chars("5") }),
 *   ...chars("n"),
 * ];
 * ```
 */
export const product = defineBeadType({
  name: "product",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

/**
 * An `integral` bead is the ∫ sign, together with its bounds. For the integral
 * from 0 to 1, `lower` holds `0` and `upper` holds `1`. Leave both out for an
 * indefinite integral, and they're `null`.
 *
 * The function being integrated and the `dx` aren't part of the bead. They're
 * the beads that come after it, just as you'd type them.
 *
 * @example
 * ```ts
 * import { bead, chars, integral } from "@bamboo-math/strands";
 *
 * // The integral of x from 0 to 1
 * const strand = [
 *   bead(integral, {}, { lower: chars("0"), upper: chars("1") }),
 *   ...chars("xdx"),
 * ];
 * ```
 */
export const integral = defineBeadType({
  name: "integral",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

/**
 * A `limit` bead is the "lim" of a limit, together with what's written below
 * it, such as `x→0`, in its `lower` slot. The expression whose limit is taken
 * isn't part of the bead: it's the beads that come after it.
 *
 * Limits can be typed, drawn, and converted to and from text such as LaTeX.
 * {@link defaultGrammar} can't parse them yet, so {@link parseStructs} reports
 * a limit as `unsupported`.
 *
 * There's also an optional `upper` slot, because the bead has the same shape as
 * {@link sum} and {@link integral}. Limits normally leave it out.
 *
 * @example
 * ```ts
 * import { bead, chars, limit } from "@bamboo-math/strands";
 *
 * // The limit of x as x approaches 0
 * const strand = [bead(limit, {}, { lower: chars("x→0") }), ...chars("x")];
 * ```
 */
export const limit = defineBeadType({
  name: "limit",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

const piecewiseSeparators = [",", ";", "space", "if"] as const;

/**
 * A `piecewise` bead is a function defined by cases, such as "x if x > 0, and 0
 * otherwise". A math input draws it as a large brace with one line for each
 * case.
 *
 * The lines are in `cases`, an array of objects that each hold a `value` and
 * the `condition` it applies under. The value for when no condition holds goes
 * in `otherwise`, which is optional.
 *
 * The `separator` property says what's drawn between each value and its
 * condition: `","`, `";"`, `"space"` for only a gap, or `"if"` for the word.
 *
 * @example
 * ```ts
 * import { bead, chars, piecewise } from "@bamboo-math/strands";
 *
 * // x if x > 0, and 0 otherwise
 * const ramp = bead(piecewise, { separator: "if" }, {
 *   cases: [{ value: chars("x"), condition: chars("x>0") }],
 *   otherwise: chars("0"),
 * });
 * ```
 */
export const piecewise = defineBeadType({
  name: "piecewise",
  properties: objectSchema<{
    separator: (typeof piecewiseSeparators)[number];
  }>({ separator: isOneOf(piecewiseSeparators) }),
  layout: col(
    colArray("cases", row(slot("value"), slot("condition"))),
    optional("otherwise"),
  ),
});

/**
 * A `system` bead is a system of equations: several equations that hold at
 * once, drawn one per line beside a large brace. The lines are in `equations`,
 * an array of objects that each hold one `equation`.
 *
 * @example
 * ```ts
 * import { bead, chars, system } from "@bamboo-math/strands";
 *
 * const strand = [
 *   bead(system, {}, {
 *     equations: [
 *       { equation: chars("x+y=10") },
 *       { equation: chars("x−y=2") },
 *     ],
 *   }),
 * ];
 * ```
 */
export const system = defineBeadType({
  name: "system",
  layout: colArray("equations", slot("equation")),
});

/**
 * An `unread` bead keeps a piece of text that couldn't be converted into math,
 * so that nothing is lost. For example, LaTeX with a command Bamboo doesn't
 * know, such as `\foo`, can become normal beads around one `unread` bead.
 *
 * You won't usually make these yourself. A text format, such as `latex()` from
 * `@bamboo-math/latex`, makes them when you call its {@link Format.read | read}
 * with `recover: true`. Every math input can show one, without a plugin.
 *
 * Its `text` property is the text that wasn't understood, and `format` is the
 * name of the format it was written in, such as `"latex"`. Writing the beads in
 * that same format puts the text back exactly. Any other format leaves it out
 * and reports it in `issues`. Math that contains an `unread` bead doesn't
 * parse, so {@link parseStructs} reports it as `unsupported`.
 */
export const unread = defineBeadType({
  name: "unread",
  properties: objectSchema<{ format: string; text: string }>({
    format: isString,
    text: isString,
  }),
});
