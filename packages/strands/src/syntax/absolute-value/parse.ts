import {
  defineLeafParselet,
  defineScope,
  type Reader,
} from "@bamboo-math/parse";
import { abs, type Context, type Node } from "@bamboo-math/structs";
import type { Bead } from "../../strand.js";
import { readPair } from "../pair/parse.js";
import { isChar, type StructsParselet } from "../shared.js";

/**
 * How many absolute value bars are open around what's being parsed, in the
 * strand it's in: a bar pairs only with bars in its own strand.
 */
const openBars = defineScope(0, { reachesNestedSources: false });

/**
 * Reads `|x|` as the absolute value of x. Since
 * the same char opens and closes, each `|` is decided as it comes. It opens
 * a new bar where an operand is expected, such as at the start or after an
 * operator, and when no bar is open. Otherwise it closes the innermost open
 * bar. So `|a|b|c|` is |a|·b·|c| and `||x|−|y||` is the absolute value of
 * |x|−|y|.
 *
 * A `|` that would close a bar opens one instead when closing would leave
 * the remaining bars unable to pair up, so `|2|x||` is |2·|x||. Bars pair
 * only within one strand. A bar without a partner, as in `|x`, is reported
 * as an `unmatchedBracket`.
 */
export const absoluteValueParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const bars = reader.scope(openBars);
    // Right after an operand, inside a bar, this `|` closes that bar, so
    // leave it to the bar parselet that opened it, unless only opening one
    // lets the bars after it pair.
    if (
      reader.juxtaposed &&
      bars > 0 &&
      (barsCanPair(reader, bars - 1, false) ||
        !barsCanPair(reader, bars + 1, true))
    ) {
      return undefined;
    }
    if (reader.consume(isChar("|")) === undefined) return undefined;
    const start = reader.gap;
    const pair = readPair(reader, {
      closes: isChar("|"),
      // A `|` right after another opens a bar of its own.
      canBeEmpty: false,
      // As above, for a `|` after something that doesn't parse, where there's
      // no telling whether an operand is expected.
      closesHere: () =>
        reader.gap > start &&
        (barsCanPair(reader, bars, false) ||
          !barsCanPair(reader, bars + 2, true)),
      inside: (run) => reader.withScope(openBars, bars + 1, run),
    });
    return pair?.inner && abs(pair.inner);
  },
});

/**
 * Whether the bars after the next item, a `|`, can each pair, with `open`
 * bars open once that `|` is read, and `opened` saying whether it opened one.
 * Two bars with nothing between them can't be a pair. Nothing else about
 * what's between them counts, so this can say yes where parsing still fails,
 * but never no where it would succeed.
 */
function barsCanPair(
  reader: Reader<Bead, Node, Context>,
  open: number,
  opened: boolean,
): boolean {
  // How many bars can be open after each bar so far, by whether that bar
  // opened one or closed one.
  let afterOpening = new Set(opened ? [open] : []);
  let afterClosing = new Set(opened ? [] : [open]);
  let empty = true;
  for (let offset = 1; reader.peek(offset) !== undefined; offset++) {
    if (!isChar("|")(reader.peek(offset)!)) {
      empty = false;
      continue;
    }
    const closable = empty ? afterClosing : [...afterOpening, ...afterClosing];
    afterOpening = new Set(
      [...afterOpening, ...afterClosing].map((n) => n + 1),
    );
    afterClosing = new Set(
      [...closable].filter((n) => n > 0).map((n) => n - 1),
    );
    empty = true;
  }
  return afterOpening.has(0) || afterClosing.has(0);
}
