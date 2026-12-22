import { bead, sum } from "@bamboo-math/strands";
import {
  bigOperator,
  emptyLimitKeyHandlers,
  limitSlots,
  underOver,
} from "../../big-operator.js";
import { defineBead } from "../../define-bead.js";
import { definePlugin } from "../../plugin.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `sums` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `sums.css`, beside it.

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: "Structures" });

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
  role: "operator",
  render: () => bigOperator("bamboo-sum", "∑", "0em"),
  read: {
    name: "sum",
    slots: limitSlots,
    speech: ({ slots }) => underOver("sigma summation", { slots }),
  },
});

/**
 * The shorthand that turns `sum` into a summation
 * sign with empty upper and lower limits and the caret in the lower one,
 * listed on the help screen as "Sum".
 */
export const sumShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "sum",
    help: structure("Sum"),
    replace: [bead(sum, {}, { upper: [], lower: [] })],
    caret: inFirst("lower"),
  }),
];

/**
 * Backspace and Delete in an empty limit of a
 * sum, which remove just that limit and keep the sign.
 */
export const sumLimitKeyHandlers = emptyLimitKeyHandlers(sum.name);

/**
 * The plugin that brings the sum bead type, the
 * `sum` shorthand that makes one, and Backspace and Delete that remove an
 * empty limit and keep the sign.
 *
 * A sum is drawn as ∑ with its limits above and below, and read as MathSpeak
 * does: "sigma summation Underscript n equals 1 Overscript 10 Endscripts".
 * The default grammar's `sumsGrammar` reads it, with the product after it, as
 * a sum. Its styles are in `@bamboo-math/input/dom/sums.css`.
 */
export const sums = definePlugin("sums", () => ({
  beads: [sumBead],
  shorthands: sumShorthands,
  keyHandlers: sumLimitKeyHandlers,
}));
