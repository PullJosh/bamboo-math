import { defineLeafParselet } from "@bamboo-math/parse";
import { subsup } from "@bamboo-math/strands";
import { defineNemethPiece, defineNemethWriter } from "../format.js";
import { parseScripts, scriptBeads, type NemethParselet } from "../reading.js";

const scriptParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    const scripts = parseScripts(reader);
    return scripts && scriptBeads(scripts);
  },
});

/**
 * Converts superscripts and subscripts, such as x² and xₙ, to and from Nemeth
 * braille. It's one of the pieces that make up {@link defaultNemeth}, which
 * {@link nemeth} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in `nemeth([symbolsNemeth(), scriptsNemeth()])`.
 *
 * The braille for x² is `⠭⠘⠆`. That's `x^2` in Braille ASCII, which spells each
 * braille cell as a keyboard character. `^` starts a superscript and `;` starts
 * a subscript, so xₙ² is `x;n^2`. If more math follows on the main line, a `"`
 * comes first to return to it, as in `x^2"+1`. A space before a sign such as =
 * does the same.
 *
 * A number that's the subscript of a letter needs no sign: x₁ is just `x1`.
 */
export const scriptsNemeth = defineNemethPiece("scripts", () => ({
  parselets: [scriptParselet],
  writers: {
    subsup: defineNemethWriter(subsup, (b, write) => [
      {
        kind: "scripts",
        sub: b.slots.sub ? write("sub") : undefined,
        sup: b.slots.sup ? write("sup") : undefined,
        short: false,
      },
    ]),
  },
}));
