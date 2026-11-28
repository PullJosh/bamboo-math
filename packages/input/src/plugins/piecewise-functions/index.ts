import { piecewise } from "@math-libraries/strands";
import { type SlotAddressOf } from "../../strand-helpers.js";
import { defineBead } from "../../define-bead.js";
import { beside, cells, mark } from "../../drawing.js";
import { definePlugin } from "../../plugin.js";
import {
  ordinal,
  readSlot,
  type Speech,
  type Verbosity,
} from "../../reading.js";
import { h, renderSlot } from "../../renderer.js";

// The `piecewiseFunctions` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `piecewise-functions.css`, beside it.

/** "StartLayout Enlarged left brace", "StartLayout" or "Layout". */
function layoutStart(verbosity: Verbosity): string {
  if (verbosity === "superbrief") return "Layout";
  if (verbosity === "brief") return "StartLayout";
  return "StartLayout Enlarged left brace";
}

const piecewiseSeparators = { ",": ",", ";": ";", space: "", if: "if" };

/**
 * Draws a brace before a column of cases, each a value, the separator, and a
 * condition.
 *
 * Reads a piecewise function as a layout of cases: "StartLayout Enlarged
 * left brace, 1st Case, x squared, if, x less than 0, 2nd Case, x, if, x
 * greater than 0, EndLayout". Brief says "StartLayout" and superbrief
 * "Layout". Each case says "if" whatever separator is drawn.
 */
export const piecewiseBead = defineBead({
  ...piecewise,
  render: (bead) => {
    const separator = piecewiseSeparators[bead.properties.separator];
    const cases = Array.from({ length: bead.slots.cases }, (_, item) => [
      renderSlot(
        { array: "cases", item, slot: "value" },
        { class: "math-piecewise-value" },
      ),
      h("span", { class: "math-piecewise-separator" }, separator),
      renderSlot(
        { array: "cases", item, slot: "condition" },
        { class: "math-piecewise-condition" },
      ),
    ]).flat();
    return beside(
      [
        mark("{", { class: "math-piecewise-brace" }),
        cells(cases, {
          columns: 3,
          align: "start",
          class: "math-piecewise-cases",
        }),
      ],
      { class: "math-piecewise" },
    );
  },
  read: {
    name: "piecewise",
    slots: {
      value: { name: "value", short: "value" },
      condition: { name: "condition", short: "cond" },
    },
    arrays: { cases: { item: "case" } },
    speech: (bead, { verbosity }) => {
      const speech: Speech<SlotAddressOf<typeof piecewise.layout>>[number][] = [
        layoutStart(verbosity),
      ];
      bead.slots.cases.forEach((_, item) => {
        speech.push(
          `, ${ordinal(item + 1)} Case`,
          ",",
          readSlot({ array: "cases", item, slot: "value" }, { cell: true }),
          ", if",
          ",",
          readSlot({ array: "cases", item, slot: "condition" }, { cell: true }),
        );
      });
      speech.push(", EndLayout");
      return speech;
    },
  },
});

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings the bead type for a
 * piecewise function, drawn as a brace before a column of cases, each a value
 * and a condition.
 *
 * Each case is read with "if" between its value and condition, whatever
 * separator the bead draws. It brings no shorthand or key to make one, so a
 * piecewise function only gets into the contents from code or a paste; once
 * there, Enter adds a case. The default grammar doesn't parse piecewise
 * functions yet. Its styles are in
 * `@math-libraries/input/dom/piecewise-functions.css`.
 */
export const piecewiseFunctions = definePlugin("piecewiseFunctions", () => ({
  beads: [piecewiseBead],
}));
