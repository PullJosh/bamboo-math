import { take } from "../../shared/symbols.js";
import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, fraction } from "@bamboo-math/strands";
import { defineUebPiece, defineUebWriter } from "../format.js";
import { closes, parseIn, type UebParselet } from "../reading.js";

const fractionParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    if (!take(reader, "(")) return undefined;
    const numerator = parseIn(reader, "slot");
    if (!closes(reader, take(reader, "./"))) return undefined;
    const denominator = parseIn(reader, "slot");
    if (!closes(reader, take(reader, ")"))) return undefined;
    return [bead(fraction, {}, { numerator, denominator })];
  },
});

/**
 * Converts fractions to and from Unified English Braille (UEB). It's one of the
 * pieces that make up {@link defaultUeb}, which {@link ueb} uses by default, so
 * you only need it if you're choosing the pieces yourself, as in
 * `ueb([symbolsUeb(), fractionsUeb()])`.
 *
 * UEB has two ways to write a fraction. If both parts are numbers, it's short:
 * ½ is `⠼⠁⠌⠃`. That's `#a/b` in Braille ASCII, which spells each braille cell
 * as a keyboard character. The `#` starts a number, and the letters a to j are
 * its digits.
 *
 * Any other fraction has a sign at each end and one in the middle, so x + 1
 * over 2 is `(x"6#a./#b)`.
 *
 * The short form is read by {@link symbolsUeb}, along with other numbers.
 */
export const fractionsUeb = defineUebPiece("fractions", () => ({
  parselets: [fractionParselet],
  writers: {
    fraction: defineUebWriter(fraction, (_, write) => [
      {
        kind: "fraction",
        numerator: write("numerator"),
        denominator: write("denominator"),
      },
    ]),
  },
}));
