import type { StandardSchemaV1 } from "@standard-schema/spec";
import { defineBeadType } from "./bead-type.js";
import { col, colArray, grid, optional, row, slot } from "./layout.js";
import { grouped, type PlainText } from "./serialize.js";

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

const greek: Readonly<Record<string, [plainText: string, latex: string]>> =
  Object.fromEntries(
    (
      [
        ["α", "alpha"],
        ["β", "beta"],
        ["γ", "gamma"],
        ["δ", "delta"],
        ["ϵ", "epsilon"],
        ["ε", "epsilon", "varepsilon"],
        ["ζ", "zeta"],
        ["η", "eta"],
        ["θ", "theta"],
        ["ϑ", "theta", "vartheta"],
        ["ι", "iota"],
        ["κ", "kappa"],
        ["λ", "lambda"],
        ["μ", "mu"],
        ["ν", "nu"],
        ["ξ", "xi"],
        ["π", "pi"],
        ["ρ", "rho"],
        ["σ", "sigma"],
        ["ς", "sigma", "varsigma"],
        ["τ", "tau"],
        ["υ", "upsilon"],
        ["ϕ", "phi"],
        ["φ", "phi", "varphi"],
        ["χ", "chi"],
        ["ψ", "psi"],
        ["ω", "omega"],
        ["Γ", "Gamma"],
        ["Δ", "Delta"],
        ["Θ", "Theta"],
        ["Λ", "Lambda"],
        ["Ξ", "Xi"],
        ["Π", "Pi"],
        ["Σ", "Sigma"],
        ["Υ", "Upsilon"],
        ["Φ", "Phi"],
        ["Ψ", "Psi"],
        ["Ω", "Omega"],
      ] as const
    ).map(([letter, name, command]: readonly string[]) => [
      letter,
      [name!, `\\${command ?? name}`],
    ]),
  );

/**
 * The plain text of characters that aren't written as themselves: ASCII, in
 * AsciiMath's spellings.
 */
const plainTextChars: Readonly<Record<string, string>> = {
  "−": "-",
  "×": "*",
  "⋅": "*",
  "·": "*",
  "∗": "*",
  "÷": "/",
  "±": "+-",
  "∓": "-+",
  "≠": "!=",
  "≤": "<=",
  "≥": ">=",
  "≈": "~~",
  "→": "->",
  "∞": "oo",
  "′": "'",
  "…": "...",
  ...Object.fromEntries(
    Object.entries(greek).map(([letter, [name]]) => [letter, name]),
  ),
};

/**
 * The LaTeX of characters that aren't written as themselves: the commands
 * parse-latex reads back as them, and LaTeX's own syntax escaped.
 */
const latexChars: Readonly<Record<string, string>> = {
  "−": "-",
  "×": "\\times",
  "⋅": "\\cdot",
  "·": "\\cdot",
  "÷": "\\div",
  "±": "\\pm",
  "∓": "\\mp",
  "≠": "\\ne",
  "≤": "\\le",
  "≥": "\\ge",
  "≈": "\\approx",
  "→": "\\to",
  "∈": "\\in",
  "∪": "\\cup",
  "∩": "\\cap",
  "∞": "\\infty",
  "∅": "\\emptyset",
  "…": "\\ldots",
  "′": "'",
  "{": "\\{",
  "}": "\\}",
  "%": "\\%",
  "#": "\\#",
  $: "\\$",
  "&": "\\&",
  _: "\\_",
  "~": "\\sim",
  "\\": "\\backslash",
  ...Object.fromEntries(
    Object.entries(greek).map(([letter, [, command]]) => [letter, command]),
  ),
};

/** One character, such as a letter, digit or operator. */
export const char = defineBeadType({
  name: "char",
  properties: objectSchema<{ value: string }>({ value: isString }),
  serialize: {
    plainText: ({ properties: { value } }) => ({
      text: plainTextChars[value] ?? value,
      closed: true,
    }),
    latex: ({ properties: { value } }) => latexChars[value] ?? value,
  },
});

/** A numerator over a denominator. */
export const fraction = defineBeadType({
  name: "fraction",
  layout: col(slot("numerator"), slot("denominator")),
  serialize: {
    plainText: (_, write) => ({
      text: `${grouped(write({ slot: "numerator" }))}/${grouped(write({ slot: "denominator" }))}`,
      closed: false,
    }),
    latex: (_, write) =>
      `\\frac{${write({ slot: "numerator" })}}{${write({ slot: "denominator" })}}`,
  },
});

/** A superscript, a subscript, or both, applied to what comes before. */
export const subsup = defineBeadType({
  name: "subsup",
  layout: col({ readFrom: "bottom" }, optional("sup"), optional("sub")),
  serialize: {
    // Never put in parentheses: it's written onto what comes before it.
    plainText: (bead, write) => ({
      text:
        (bead.slots.sub ? `_${grouped(write({ slot: "sub" }))}` : "") +
        (bead.slots.sup ? `^${grouped(write({ slot: "sup" }))}` : ""),
      closed: true,
    }),
    latex: (bead, write) =>
      (bead.slots.sub ? `_{${write({ slot: "sub" })}}` : "") +
      (bead.slots.sup ? `^{${write({ slot: "sup" })}}` : ""),
  },
});

/** A root, with an optional index as in a cube root. */
export const radical = defineBeadType({
  name: "radical",
  layout: row(optional("index"), slot("radicand")),
  serialize: {
    plainText: (bead, write) => ({
      text: bead.slots.index
        ? `root(${write({ slot: "index" }).text})(${write({ slot: "radicand" }).text})`
        : `sqrt(${write({ slot: "radicand" }).text})`,
      closed: true,
    }),
    latex: (bead, write) =>
      bead.slots.index
        ? `\\sqrt[${write({ slot: "index" })}]{${write({ slot: "radicand" })}}`
        : `\\sqrt{${write({ slot: "radicand" })}}`,
  },
});

/** A grid of entries. */
export const matrix = defineBeadType({
  name: "matrix",
  layout: grid("cells", slot("entry")),
  serialize: {
    plainText: (bead, write) => ({
      text: `[${bead.slots.cells
        .map(
          (cells, r) =>
            `[${cells.map((_, c) => write({ array: "cells", row: r, col: c, slot: "entry" }).text).join(",")}]`,
        )
        .join(",")}]`,
      closed: true,
    }),
    latex: (bead, write) =>
      `\\begin{bmatrix}${bead.slots.cells
        .map((cells, r) =>
          cells
            .map((_, c) =>
              write({ array: "cells", row: r, col: c, slot: "entry" }),
            )
            .join("&"),
        )
        .join("\\\\")}\\end{bmatrix}`,
  },
});

/**
 * The serializers of a big operator written `word` in plain text and
 * `command` in LaTeX, with its lower limit as a subscript and its upper as a
 * superscript: `sum_(i=1)^n`, `\sum_{i=1}^{n}`.
 */
function bigOperatorSerializers(word: string, command: string) {
  return {
    plainText: (
      bead: { slots: { upper: unknown; lower: unknown } },
      write: (address: { slot: "upper" | "lower" }) => PlainText,
    ): PlainText => ({
      text:
        word +
        (bead.slots.lower ? `_${grouped(write({ slot: "lower" }))}` : "") +
        (bead.slots.upper ? `^${grouped(write({ slot: "upper" }))}` : ""),
      closed: true,
    }),
    latex: (
      bead: { slots: { upper: unknown; lower: unknown } },
      write: (address: { slot: "upper" | "lower" }) => string,
    ): string =>
      command +
      (bead.slots.lower ? `_{${write({ slot: "lower" })}}` : "") +
      (bead.slots.upper ? `^{${write({ slot: "upper" })}}` : ""),
  };
}

/** A summation sign with optional upper and lower limits. */
export const sum = defineBeadType({
  name: "sum",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
  serialize: bigOperatorSerializers("sum", "\\sum"),
});

/** An integral sign with optional upper and lower limits. */
export const integral = defineBeadType({
  name: "integral",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
  serialize: bigOperatorSerializers("int", "\\int"),
});

/** A limit, as in "lim" with what the variable approaches below it. */
export const limit = defineBeadType({
  name: "limit",
  layout: col({ readFrom: "bottom" }, optional("upper"), optional("lower")),
  serialize: bigOperatorSerializers("lim", "\\lim"),
});

const piecewiseSeparators = [",", ";", "space", "if"] as const;

/** A piecewise function: a column of cases, each a value and a condition. */
export const piecewise = defineBeadType({
  name: "piecewise",
  properties: objectSchema<{
    separator: (typeof piecewiseSeparators)[number];
  }>({ separator: isOneOf(piecewiseSeparators) }),
  layout: colArray("cases", row(slot("value"), slot("condition"))),
  serialize: {
    plainText: (bead, write) => ({
      text: `{${bead.slots.cases
        .map((_, item) => {
          const value = write({ array: "cases", item, slot: "value" }).text;
          const condition = write({ array: "cases", item, slot: "condition" });
          const word = bead.properties.separator === "if" ? "if " : "";
          return `(${value}, ${word}${condition.text})`;
        })
        .join(",")}:}`,
      closed: true,
    }),
    latex: (bead, write) => {
      const separator = {
        ",": ", & ",
        ";": "; & ",
        space: " & ",
        if: " & \\text{if }",
      }[bead.properties.separator];
      const rows = bead.slots.cases.map(
        (_, item) =>
          write({ array: "cases", item, slot: "value" }) +
          separator +
          write({ array: "cases", item, slot: "condition" }),
      );
      return `\\begin{cases}${rows.join("\\\\")}\\end{cases}`;
    },
  },
});

/** A system of equations, one per line. */
export const system = defineBeadType({
  name: "system",
  layout: colArray("equations", slot("equation")),
  serialize: {
    plainText: (bead, write) => ({
      text: `{${bead.slots.equations
        .map(
          (_, item) =>
            `(${write({ array: "equations", item, slot: "equation" }).text})`,
        )
        .join(",")}:}`,
      closed: true,
    }),
    latex: (bead, write) =>
      `\\begin{cases}${bead.slots.equations
        .map((_, item) => write({ array: "equations", item, slot: "equation" }))
        .join("\\\\")}\\end{cases}`,
  },
});
