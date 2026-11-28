import { system } from "@math-libraries/strands";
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
import { renderSlot } from "../../renderer.js";

// The `systems` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `systems.css`, beside it.

/** "StartLayout Enlarged left brace", "StartLayout" or "Layout". */
function layoutStart(verbosity: Verbosity): string {
  if (verbosity === "superbrief") return "Layout";
  if (verbosity === "brief") return "StartLayout";
  return "StartLayout Enlarged left brace";
}

/**
 * Draws a brace before a column of equations.
 *
 * Reads a system of equations as MathSpeak reads a layout of one column:
 * "StartLayout Enlarged left brace 1st Row x plus y equals 7 2nd Row x
 * minus y equals 1 EndLayout". Brief says "StartLayout" and superbrief
 * "Layout", as for a piecewise function.
 */
export const systemBead = defineBead({
  ...system,
  render: (bead) =>
    beside(
      [
        mark("{", { class: "math-system-brace" }),
        cells(
          Array.from({ length: bead.slots.equations }, (_, item) =>
            renderSlot(
              { array: "equations", item, slot: "equation" },
              { class: "math-system-equation" },
            ),
          ),
          { columns: 1, align: "start", class: "math-system-equations" },
        ),
      ],
      { class: "math-system" },
    ),
  read: {
    name: "system",
    slots: { equation: { name: "equation", short: "eq" } },
    arrays: { equations: { item: "row" } },
    speech: (bead, { verbosity }) => {
      const speech: Speech<SlotAddressOf<typeof system.layout>>[number][] = [
        layoutStart(verbosity),
      ];
      bead.slots.equations.forEach((_, item) => {
        speech.push(
          `${ordinal(item + 1)} Row`,
          readSlot(
            { array: "equations", item, slot: "equation" },
            { cell: true },
          ),
        );
      });
      speech.push("EndLayout");
      return speech;
    },
  },
});

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings the bead type for a system
 * of equations, drawn as a brace before a column of equations.
 *
 * A system is read as MathSpeak reads a one-column layout: "StartLayout
 * Enlarged left brace 1st Row x plus y equals 7 2nd Row … EndLayout". It
 * brings no shorthand or key to make one, so a system only gets into the
 * contents from code or a paste; once there, Enter adds an equation. Its
 * styles are in `@math-libraries/input/dom/systems.css`.
 */
export const systems = definePlugin("systems", () => ({
  beads: [systemBead],
}));
