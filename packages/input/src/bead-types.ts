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
      vendor: "@math-libraries/input",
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

/** One character, such as a letter, digit or operator. */
export const char = defineBeadType({
  name: "char",
  properties: objectSchema<{ value: string }>({ value: isString }),
});

/** A numerator over a denominator. */
export const fraction = defineBeadType({
  name: "fraction",
  layout: col(slot("numerator"), slot("denominator")),
});

/** A superscript, a subscript, or both, applied to what comes before. */
export const subsup = defineBeadType({
  name: "subsup",
  layout: col({ readFrom: "bottom" }, optional("sup"), optional("sub")),
});

/** A root, with an optional index as in a cube root. */
export const radical = defineBeadType({
  name: "radical",
  layout: row(optional("index"), slot("radicand")),
});

/** A grid of entries. */
export const matrix = defineBeadType({
  name: "matrix",
  layout: grid("cells", slot("entry")),
});

/** A summation sign with optional upper and lower limits. */
export const sum = defineBeadType({
  name: "sum",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

/** An integral sign with optional upper and lower limits. */
export const integral = defineBeadType({
  name: "integral",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

/** A limit, as in "lim" with what the variable approaches below it. */
export const limit = defineBeadType({
  name: "limit",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
});

const piecewiseSeparators = [",", ";", "space", "if"] as const;

/** A piecewise function: a column of cases, each a value and a condition. */
export const piecewise = defineBeadType({
  name: "piecewise",
  properties: objectSchema<{
    separator: (typeof piecewiseSeparators)[number];
  }>({ separator: isOneOf(piecewiseSeparators) }),
  layout: colArray("cases", row(slot("value"), slot("condition"))),
});

/** A system of equations, one per line. */
export const system = defineBeadType({
  name: "system",
  layout: colArray("equations", slot("equation")),
});

/** Every built-in bead type. */
export const defaultBeadTypes = [
  char,
  fraction,
  subsup,
  radical,
  matrix,
  sum,
  integral,
  limit,
  piecewise,
  system,
] as const;
