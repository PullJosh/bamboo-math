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
 * Subscripts and superscripts, written `x;n^2`, with the return to the baseline
 * where something follows. A numeral that's the subscript of a letter needs no
 * indicator: x₁ is `x1`.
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
