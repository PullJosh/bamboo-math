import { bead, fraction, strandAt } from "@bamboo-math/strands";
import { defineKeyHandler } from "../../key-handler.js";
import type { StrandRange } from "../../range.js";
import { defaultStart, type NumeratorRule } from "./numerator.js";

/**
 * Makes a key handler for `/` that makes a fraction,
 * with your own rule for what goes in the numerator.
 *
 * With a strand range selected, the range becomes the numerator; a slot range
 * is cleared first. With only a caret, `numerator` decides what's taken. The
 * caret then goes to the denominator, or to the numerator if it's empty. The
 * help screen lists it as "Fraction". {@link slashFraction} is the one made
 * without a `numerator`, which takes what {@link defaultStart} says.
 */
export function defineSlashFraction({
  numerator,
}: { numerator?: NumeratorRule } = {}) {
  return defineKeyHandler({
    help: { name: "Fraction", section: "Editing" },
    keys: "/",
    handle(_press, tx) {
      let { range } = tx;
      // A slot range is cleared, as typing would, and the fraction made in
      // its first slot.
      if (range.kind === "slots") {
        tx.delete(range);
        range = tx.range as StrandRange;
      }
      let { start } = range;
      if (start === range.end) {
        const byDefault = defaultStart(tx, range);
        const strand = strandAt(tx.state.root, range.path);
        start = numerator?.(strand, range.end, byDefault) ?? byDefault;
      }
      const empty = start === range.end;
      tx.wrap(
        { ...range, start },
        bead(fraction),
        "numerator",
        empty ? "numerator" : "denominator",
      );
    },
  });
}

/**
 * The key handler for `/` that the
 * {@link fractions} plugin uses by default, made by
 * {@link defineSlashFraction} with no rule of its own.
 */
export const slashFraction = defineSlashFraction();
