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
 * A bead holding one character, such as a letter,
 * digit, operator or bracket, as its `value` property. Most of what a user
 * types is chars.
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
 * A bead for a fraction, with `numerator` and
 * `denominator` slots stacked in a column.
 */
export const fraction = defineBeadType({
  name: "fraction",
  layout: col(slot("numerator"), slot("denominator")),
});

/**
 * A bead for a superscript, a subscript or both,
 * with optional `sup` and `sub` slots. It attaches to the bead before it, as
 * the `2` in `x²` attaches to the `x`. It is read from the bottom, subscript
 * first.
 */
export const subsup = defineBeadType({
  name: "subsup",
  layout: col({ readFrom: "bottom" }, optional("sup"), optional("sub")),
});

/**
 * A bead for a root, with a `radicand` slot and an
 * optional `index` slot. Without an index it's a square root.
 */
export const radical = defineBeadType({
  name: "radical",
  layout: row(optional("index"), slot("radicand")),
});

/**
 * A bead for a matrix, a grid slot array named
 * `cells` whose items each hold one `entry` slot. A new matrix bead is
 * 1 × 1.
 */
export const matrix = defineBeadType({
  name: "matrix",
  layout: grid("cells", slot("entry")),
});

/**
 * A bead for a summation sign, with optional
 * `upper` and `lower` slots for its limits. The bead holds only the sign
 * and its limits; the summand is the beads that follow it in the strand.
 */
export const sum = defineBeadType({
  name: "sum",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

/**
 * A bead for a product sign, with optional
 * `upper` and `lower` slots for its limits, as {@link sum} has. What's
 * multiplied is the beads that follow it in the strand.
 */
export const product = defineBeadType({
  name: "product",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

/**
 * A bead for an integral sign, with optional
 * `upper` and `lower` slots for its bounds. The integrand and the `dx` are
 * the beads that follow it in the strand.
 */
export const integral = defineBeadType({
  name: "integral",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

/**
 * A bead for "lim", with what the variable
 * approaches in its `lower` slot, as in `x → 0`. The expression whose limit
 * is taken is the beads that follow it in the strand. It has the same
 * optional `upper` and `lower` slots as {@link sum} and {@link integral}.
 */
export const limit = defineBeadType({
  name: "limit",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

const piecewiseSeparators = [",", ";", "space", "if"] as const;

/**
 * A bead for a piecewise function: a column slot
 * array named `cases`, each case a `value` slot and a `condition` slot, and
 * below it an optional `otherwise` slot, for the value where no case applies.
 * Its `separator` property is how each case's value is separated from its
 * condition when it is written: `","`, `";"`, `"space"` or `"if"`.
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
 * A bead for a system of equations, a column slot
 * array named `equations` with one `equation` slot per line.
 */
export const system = defineBeadType({
  name: "system",
  layout: colArray("equations", slot("equation")),
});

/**
 * A bead for text that a flat format couldn't read, as
 * a {@link Format} makes them when it reads with `recover`. `format` is the format's
 * name and `text` is the part of the text it couldn't read, such as `\foo`.
 * The format writes the text back exactly as it was, and any other format
 * leaves it out. No grammar reads one, so contents that hold one don't parse.
 */
export const unread = defineBeadType({
  name: "unread",
  properties: objectSchema<{ format: string; text: string }>({
    format: isString,
    text: isString,
  }),
});
