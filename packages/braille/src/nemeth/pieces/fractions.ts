import { take } from "../../shared/symbols.js";
import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, fraction } from "@bamboo-math/strands";
import { defineNemethPiece, defineNemethWriter } from "../format.js";
import {
  closes,
  parseIn,
  takePrefixed,
  type NemethParselet,
} from "../reading.js";

const fractionParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    if (!takePrefixed(reader, ",", "?") && !take(reader, "_?")) {
      return undefined;
    }
    const numerator = parseIn(reader, "numerator");
    if (!closes(reader, takePrefixed(reader, ",", "/"))) return undefined;
    const denominator = parseIn(reader, "denominator");
    const ended = takePrefixed(reader, ",", "#") || take(reader, "_#");
    if (!closes(reader, ended)) return undefined;
    return [bead(fraction, {}, { numerator, denominator })];
  },
});

/**
 * Converts fractions to and from Nemeth braille. It's one of the pieces that
 * make up {@link defaultNemeth}, which {@link nemeth} uses by default, so you
 * only need it if you're choosing the pieces yourself, as in
 * `nemeth([symbolsNemeth(), fractionsNemeth()])`.
 *
 * One half is `⠹⠂⠌⠆⠼`. That's `?1/2#` in Braille ASCII, which spells each
 * braille cell as a keyboard character: `?` starts the fraction, `/` is its
 * line, and `#` ends it.
 *
 * Two cases look different. A fraction with another fraction inside it has an
 * extra `,` before each of its own signs, or more for deeper ones, so ½ over 3
 * is `,??1/2#,/3,#`. The fraction of a mixed number has `_` before the signs
 * that start and end it, so 3½ is `#3_?1/2_#`. When reading, these extra cells
 * can be missing.
 */
export const fractionsNemeth = defineNemethPiece("fractions", () => ({
  parselets: [fractionParselet],
  writers: {
    fraction: defineNemethWriter(fraction, (_, write) => [
      {
        kind: "fraction",
        numerator: write("numerator"),
        denominator: write("denominator"),
        mixed: false,
      },
    ]),
  },
}));
