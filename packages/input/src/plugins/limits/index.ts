import { bead, limit } from "@math-libraries/strands";
import { bigOperator, limitSlots, underOver } from "../../big-operator.js";
import { defineBead } from "../../define-bead.js";
import { definePlugin } from "../../plugin.js";
import { structuresSection } from "../../shortcuts.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `limits` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `limits.css`, beside it.

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: structuresSection });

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
  render: () => bigOperator("math-limit", "lim"),
  read: {
    name: "limit",
    slots: limitSlots,
    speech: ({ slots }) => underOver("limit", { slots }),
  },
});

/**
 * AI-GENERATED DESCRIPTION: The shorthand that turns `lim` into a limit with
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
 * AI-GENERATED DESCRIPTION: The plugin that brings the limit bead type and
 * the `lim` shorthand that makes one.
 *
 * A limit is drawn as "lim" with its approach below it, and read as
 * MathSpeak does: "limit Underscript x right arrow 0 Endscripts". The default
 * grammar doesn't parse limits yet, so they have no meaning in the parsed
 * contents. Its styles are in `@math-libraries/input/dom/limits.css`.
 */
export const limits = definePlugin("limits", () => ({
  beads: [limitBead],
  shorthands: limitShorthands,
}));
