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
 * The plugin that brings the limit bead type, the
 * `lim` shorthand that makes one, and Backspace and Delete that remove an
 * empty limit slot and keep the sign.
 *
 * A limit is drawn as "lim" with its approach below it, and read as
 * MathSpeak does: "limit Underscript x right arrow 0 Endscripts". The default
 * grammar doesn't parse limits yet, so they have no meaning in the parsed
 * contents. Its styles are in `@bamboo-math/input/dom/limits.css`.
 */
export const limits = definePlugin("limits", () => ({
  beads: [limitBead],
  shorthands: limitShorthands,
  keyHandlers: limitLimitKeyHandlers,
}));
