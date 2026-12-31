import { system } from "@bamboo-math/strands";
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
        mark("{", { class: "bamboo-system-brace" }),
        cells(
          Array.from({ length: bead.slots.equations }, (_, item) =>
            renderSlot(
              { array: "equations", item, slot: "equation" },
              { class: "bamboo-system-equation" },
            ),
          ),
          { columns: 1, align: "start", class: "bamboo-system-equations" },
        ),
      ],
      { class: "bamboo-system" },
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
 * Lets a math input hold a system of equations, drawn as a tall brace in front
 * of a column of equations.
 *
 * There's no key or word that makes one yet, so people can't type a system from
 * scratch. It has to come from a paste, or from your code, as in the example
 * below. Once a system is in the input, it can be edited, and Enter adds
 * another equation.
 *
 * This plugin is included in `defaults()`. If you're building your own list of
 * plugins, also import its stylesheet, `@bamboo-math/input/dom/systems.css`.
 *
 * Screen readers hear each equation as a numbered row: "StartLayout Enlarged
 * left brace 1st Row x plus y equals 7 2nd Row … EndLayout". That's the wording
 * of MathSpeak, a standard for speaking math.
 *
 * @example
 * ```ts
 * import { bead, char, system } from "@bamboo-math/strands";
 *
 * const chars = (text: string) =>
 *   [...text].map((value) => bead(char, { value }));
 *
 * // Pass this as the `value` of an input to start with this system.
 * const value = [
 *   bead(
 *     system,
 *     {},
 *     {
 *       equations: [{ equation: chars("x+y=7") }, { equation: chars("x−y=1") }],
 *     },
 *   ),
 * ];
 * ```
 */
export const systems = definePlugin("systems", () => ({
  beads: [systemBead],
}));
