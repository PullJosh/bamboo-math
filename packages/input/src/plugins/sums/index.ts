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
 * Lets people type sums written with ∑. Typing `sum` makes the sign with empty
 * limits below and above it, and puts the caret in the lower one, ready for
 * something like `n = 1`. What's being added up is typed after the sign.
 *
 * Pressing Backspace or Delete in an empty limit removes that limit and keeps
 * the sign, for a sum written with only a lower limit or with neither.
 *
 * You already have this plugin if you use `defaults()`. In your own list of
 * plugins, also import its stylesheet, `@bamboo-math/input/dom/sums.css`.
 *
 * The default grammar includes `sumsGrammar`, so an input understands a sum
 * that has both limits, with the lower one written like `n = 1`. A sum covers
 * what's multiplied together just after the sign, so ∑ 2n + 1 means (∑ 2n) + 1.
 * A sum without both limits can be typed and drawn, but not parsed.
 *
 * Screen readers hear "sigma summation Underscript n equals 1 Overscript 10
 * Endscripts", the wording of MathSpeak, a standard for speaking math.
 */
export const sums = definePlugin("sums", () => ({
  beads: [sumBead],
  shorthands: sumShorthands,
  keyHandlers: sumLimitKeyHandlers,
}));
