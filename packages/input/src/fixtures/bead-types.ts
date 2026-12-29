import { z } from "zod";
import {
  defineBeadType,
  col,
  colArray,
  optional,
  row,
  rowArray,
  slot,
} from "@bamboo-math/strands";
import { defineLatexPiece, defineLatexWriter } from "@bamboo-math/latex";
import {
  definePlainTextPiece,
  definePlainTextWriter,
  grouped,
} from "@bamboo-math/plain-text";

// Custom bead types for the playground and tests, mixed with the built-ins
// the way an input author would. They are not a standard bead set.

/**
 * A test bead type for an accent over a base, such
 * as x̂. Its `style` property is `"hat"`, `"tilde"` or `"bar"`.
 */
export const accent = defineBeadType({
  name: "accent",
  properties: z.object({ style: z.enum(["hat", "tilde", "bar"]) }),
  layout: slot("base"),
});

/**
 * A test bead type for a piecewise function whose
 * cases can leave out the condition, as an "otherwise" case does. Each case
 * is an item of the `cases` column with a `value` slot and an optional
 * `condition` slot.
 */
export const piecewiseOptionalCond = defineBeadType({
  name: "piecewiseOptionalCond",
  properties: z.object({
    separator: z.enum([",", ";", "space", "if"]),
  }),
  layout: colArray("cases", row(slot("value"), optional("condition"))),
});

/**
 * A test bead type for scripts written before a
 * base, as in ¹⁴₆C. Both `presup` and `presub` are optional slots.
 */
export const prescript = defineBeadType({
  name: "prescript",
  layout: row(col(optional("presup"), optional("presub")), slot("base")),
});

/**
 * A test bead type for a list in parentheses, such
 * as (a, b, c), with one `entry` slot per item of its `entries` row.
 */
export const tuple = defineBeadType({
  name: "tuple",
  layout: rowArray("entries", slot("entry")),
});

/**
 * A test bead type for long division: a `quotient`
 * slot written above a `divisor` slot and a `dividend` slot.
 */
export const longDivision = defineBeadType({
  name: "longDivision",
  layout: col(slot("quotient"), row(slot("divisor"), slot("dividend"))),
});

/** The bead types the fixtures add to the built-ins. */
export const customBeadTypes = [
  accent,
  piecewiseOptionalCond,
  prescript,
  tuple,
  longDivision,
];

const fixturesLatex = defineLatexPiece("fixtures", () => ({
  writers: {
    accent: defineLatexWriter(accent, ({ properties: { style } }, write) => [
      `\\${style}{`,
      write("base"),
      "}",
    ]),
    piecewiseOptionalCond: defineLatexWriter(
      piecewiseOptionalCond,
      (bead, write) => [
        "\\begin{cases}",
        bead.slots.cases.map((itemOf, item) => [
          item > 0 ? "\\\\" : "",
          write({ array: "cases", item, slot: "value" }),
          itemOf.condition
            ? [" & ", write({ array: "cases", item, slot: "condition" })]
            : "",
        ]),
        "\\end{cases}",
      ],
    ),
    prescript: defineLatexWriter(prescript, (bead, write) => [
      "{}",
      bead.slots.presub ? ["_{", write("presub"), "}"] : "",
      bead.slots.presup ? ["^{", write("presup"), "}"] : "",
      write("base"),
    ]),
    tuple: defineLatexWriter(tuple, (bead, write) => [
      "(",
      bead.slots.entries.map((_, item) => [
        item > 0 ? "," : "",
        write({ array: "entries", item, slot: "entry" }),
      ]),
      ")",
    ]),
    longDivision: defineLatexWriter(longDivision, (_, write) => [
      write("divisor"),
      "\\,\\overline{\\smash{)}",
      write("dividend"),
      "}",
    ]),
  },
}));

const fixturesPlainText = definePlainTextPiece("fixtures", () => ({
  writers: {
    accent: definePlainTextWriter(accent, (bead, write) => ({
      text: `${bead.properties.style}(${write("base").text})`,
      closed: true,
    })),
    piecewiseOptionalCond: definePlainTextWriter(
      piecewiseOptionalCond,
      (bead, write) => {
        const cases = bead.slots.cases.map((itemOf, item) => {
          const value = write({ array: "cases", item, slot: "value" }).text;
          if (!itemOf.condition) return `(${value})`;
          const condition = write({ array: "cases", item, slot: "condition" });
          return `(${value}, ${condition.text})`;
        });
        return { text: `{${cases.join(",")}:}`, closed: true };
      },
    ),
    prescript: definePlainTextWriter(prescript, (bead, write) => ({
      text:
        (bead.slots.presub ? `_${grouped(write("presub"))}` : "") +
        (bead.slots.presup ? `^${grouped(write("presup"))}` : "") +
        grouped(write("base")),
      closed: false,
    })),
    tuple: definePlainTextWriter(tuple, (bead, write) => ({
      text: `(${bead.slots.entries
        .map((_, item) => write({ array: "entries", item, slot: "entry" }).text)
        .join(",")})`,
      closed: true,
    })),
    longDivision: definePlainTextWriter(longDivision, (_, write) => ({
      text: `${grouped(write("dividend"))}/${grouped(write("divisor"))}`,
      closed: false,
    })),
  },
}));

/** How the fixtures' bead types are written as LaTeX and plain text. */
export const customFormatPieces = [fixturesLatex(), fixturesPlainText()];

export { chars } from "@bamboo-math/strands";
