import { z } from "zod";
import {
  defineBeadType,
  col,
  colArray,
  optional,
  row,
  rowArray,
  slot,
  type BeadSerializers,
} from "@math-libraries/strands";
import { grouped } from "../strand-helpers.js";

// Custom bead types for the playground and tests, mixed with the built-ins
// the way an input author would. They are not a standard bead set.

/**
 * AI-GENERATED DESCRIPTION: A test bead type for an accent over a base, such
 * as x̂. Its `style` property is `"hat"`, `"tilde"` or `"bar"`, written in
 * LaTeX as `\hat`, `\tilde` or `\bar`.
 */
export const accent = defineBeadType({
  name: "accent",
  properties: z.object({ style: z.enum(["hat", "tilde", "bar"]) }),
  layout: slot("base"),
  serialize: {
    plainText: ({ properties: { style } }, write) => ({
      text: `${style}(${write({ slot: "base" }).text})`,
      closed: true,
    }),
    latex: ({ properties: { style } }, write) =>
      `\\${style}{${write({ slot: "base" })}}`,
  },
});

/**
 * AI-GENERATED DESCRIPTION: A test bead type for a piecewise function whose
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
  serialize: {
    plainText: (bead, write) => ({
      text: `{${bead.slots.cases
        .map((item, i) => {
          const value = write({ array: "cases", item: i, slot: "value" }).text;
          if (!item.condition) return `(${value})`;
          const condition = write({
            array: "cases",
            item: i,
            slot: "condition",
          });
          return `(${value}, ${condition.text})`;
        })
        .join(",")}:}`,
      closed: true,
    }),
    latex: (bead, write) =>
      `\\begin{cases}${bead.slots.cases
        .map(
          (item, i) =>
            write({ array: "cases", item: i, slot: "value" }) +
            (item.condition
              ? ` & ${write({ array: "cases", item: i, slot: "condition" })}`
              : ""),
        )
        .join("\\\\")}\\end{cases}`,
  },
});

/**
 * AI-GENERATED DESCRIPTION: A test bead type for scripts written before a
 * base, as in ¹⁴₆C. Both `presup` and `presub` are optional slots.
 */
export const prescript = defineBeadType({
  name: "prescript",
  layout: row(col(optional("presup"), optional("presub")), slot("base")),
  serialize: {
    plainText: (bead, write) => ({
      text:
        (bead.slots.presub ? `_${grouped(write({ slot: "presub" }))}` : "") +
        (bead.slots.presup ? `^${grouped(write({ slot: "presup" }))}` : "") +
        grouped(write({ slot: "base" })),
      closed: false,
    }),
    latex: (bead, write) =>
      `{}${bead.slots.presub ? `_{${write({ slot: "presub" })}}` : ""}${
        bead.slots.presup ? `^{${write({ slot: "presup" })}}` : ""
      }${write({ slot: "base" })}`,
  },
});

/**
 * AI-GENERATED DESCRIPTION: A test bead type for a list in parentheses, such
 * as (a, b, c), with one `entry` slot per item of its `entries` row.
 */
export const tuple = defineBeadType({
  name: "tuple",
  layout: rowArray("entries", slot("entry")),
  serialize: {
    plainText: (bead, write) => ({
      text: `(${bead.slots.entries
        .map((_, item) => write({ array: "entries", item, slot: "entry" }).text)
        .join(",")})`,
      closed: true,
    }),
    latex: (bead, write) =>
      `(${bead.slots.entries
        .map((_, item) => write({ array: "entries", item, slot: "entry" }))
        .join(",")})`,
  },
});

/**
 * AI-GENERATED DESCRIPTION: A test bead type for long division: a `quotient`
 * slot written above a `divisor` slot and a `dividend` slot.
 */
export const longDivision = defineBeadType({
  name: "longDivision",
  layout: col(slot("quotient"), row(slot("divisor"), slot("dividend"))),
  serialize: {
    plainText: (_, write) => ({
      text: `${grouped(write({ slot: "dividend" }))}/${grouped(write({ slot: "divisor" }))}`,
      closed: false,
    }),
    latex: (_, write) =>
      `${write({ slot: "divisor" })}\\,\\overline{\\smash{)}${write({ slot: "dividend" })}}`,
  },
});

/** The bead types the fixtures add to the built-ins. */
export const customBeadTypes = [
  accent,
  piecewiseOptionalCond,
  prescript,
  tuple,
  longDivision,
];

export { chars } from "@math-libraries/strands";

/**
 * AI-GENERATED DESCRIPTION: Bead serializers for bead types made in tests,
 * which write every bead as its bead type's name: `\text{name}` in LaTeX.
 * Use them where a test needs a bead type but doesn't care how it's
 * written.
 */
export const testSerializers = {
  plainText: ({ type }: { type: string }) => ({ text: type, closed: true }),
  latex: ({ type }: { type: string }) => `\\text{${type}}`,
} satisfies BeadSerializers;
