import { bead, limit } from "@bamboo-math/strands";
import {
  bigOperator,
  emptyLimitKeyHandlers,
  limitSlots,
  underOver,
} from "../../big-operator.js";
import { defineBead } from "../../define-bead.js";
import { definePlugin } from "../../plugin.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `limits` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `limits.css`, beside it.

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: "Structures" });

/** A caret at the start of a slot of the first bead of the replacement. */
const inFirst = (slot: string) => ({ path: [{ bead: 0, slot }], gap: 0 });

/**
 * Draws "lim" with what's above and below it.
 *
 * Reads a limit as MathSpeak does: "limit Underscript x right arrow 0
 * Endscripts", at every verbosity.
 */
export const limitBead = defineBead({
  ...limit,
  role: "operator",
  render: () => bigOperator("bamboo-limit", "lim"),
  read: {
    name: "limit",
    slots: limitSlots,
    speech: ({ slots }) => underOver("limit", { slots }),
  },
});

/**
 * The shorthand that turns `lim` into a limit with
 * the caret in its lower slot, listed on the help screen as "Limit".
 */
export const limitShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "lim",
    help: structure("Limit"),
    replace: [bead(limit, {}, { lower: [] })],
    caret: inFirst("lower"),
  }),
];

/**
 * Backspace and Delete in an empty limit of a
 * limit, which remove just that limit and keep the sign.
 */
export const limitLimitKeyHandlers = emptyLimitKeyHandlers(limit.name);

/**
 * Lets people type limits, such as the limit of 1/x as x approaches 0. Typing
 * `lim` makes the word "lim" with a space below it for `x → 0`, and puts the
 * caret there. (`->` types the arrow.)
 *
 * **The default grammar can't parse limits yet.** They can be typed, drawn and
 * read aloud, but an input that contains one doesn't get a parsed meaning, so
 * you can't evaluate it.
 *
 * This plugin is included in `defaults()`. In your own list of plugins, also
 * import its stylesheet, `@bamboo-math/input/dom/limits.css`.
 *
 * Backspace or Delete in the space below "lim", when it's empty, removes the
 * space and keeps the word.
 *
 * Screen readers hear "limit Underscript x right arrow 0 Endscripts", the
 * wording of MathSpeak, a standard for speaking math.
 */
export const limits = definePlugin("limits", () => ({
  beads: [limitBead],
  shorthands: limitShorthands,
  keyHandlers: limitLimitKeyHandlers,
}));
