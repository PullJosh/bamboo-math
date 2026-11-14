import {
  bead,
  defineUnsupportedBeadParselet,
  sum,
} from "@math-libraries/strands";
import { bigOperator, limitSlots, underOver } from "../../big-operator.js";
import { defineBead } from "../../define-bead.js";
import { definePlugin } from "../../plugin.js";
import { structuresSection } from "../../shortcuts.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `sums` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `sums.css`, beside it.

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: structuresSection });

/** A caret at the start of a slot of the first bead of the replacement. */
const inFirst = (slot: string) => ({ path: [{ bead: 0, slot }], gap: 0 });

/**
 * Draws a summation sign with its limits above and below.
 *
 * Reads a sum as MathSpeak does, with its limits as Underscript and
 * Overscript: "sigma summation Underscript n equals 1 Overscript 10
 * Endscripts", at every verbosity.
 */
export const sumBead = defineBead({
  ...sum,
  render: () => bigOperator("math-sum", "∑", "0.35em"),
  read: {
    name: "sum",
    slots: limitSlots,
    speech: ({ slots }) => underOver("sigma summation", { slots }),
  },
});

/** The shorthand for a sum: `sum`. */
export const sumShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "sum",
    help: structure("Sum"),
    replace: [bead(sum, {}, { upper: [], lower: [] })],
    caret: inFirst("lower"),
  }),
];

/** Sums, with `sum`, which parse as unsupported for now. */
export const sums = definePlugin("sums", () => ({
  beads: [sumBead],
  shorthands: sumShorthands,
  parselets: [defineUnsupportedBeadParselet(sumBead)],
}));
