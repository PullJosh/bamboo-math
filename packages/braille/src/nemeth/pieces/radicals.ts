import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, radical } from "@bamboo-math/strands";
import { defineNemethPiece, defineNemethWriter } from "../format.js";
import {
  closes,
  parseIn,
  placeOf,
  takePrefixed,
  valueAt,
  type NemethParselet,
} from "../reading.js";

const radicalParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    // Here, these end what's being read.
    const place = placeOf(reader);
    const isUpperLimit = place === "lower limit" && valueAt(reader, -1) !== "%";
    const hasIndex = !isUpperLimit && takePrefixed(reader, ".", "<");
    const index = hasIndex ? parseIn(reader, "index") : null;
    if (!hasIndex && place === "index") return undefined;
    const opened = takePrefixed(reader, ".", ">");
    if (!opened && (!hasIndex || !closes(reader, false))) return undefined;
    const radicand = parseIn(reader, "slot");
    if (!closes(reader, takePrefixed(reader, ".", "]"))) return undefined;
    return [bead(radical, {}, { index, radicand })];
  },
});

/**
 * Converts square roots and other roots to and from Nemeth braille. It's one of
 * the pieces that make up {@link defaultNemeth}, which {@link nemeth} uses by
 * default, so you only need it if you're choosing the pieces yourself, as in
 * `nemeth([symbolsNemeth(), radicalsNemeth()])`.
 *
 * The square root of x is `⠜⠭⠻`. That's `>x]` in Braille ASCII, which spells
 * each braille cell as a keyboard character: `>` starts the root and `]` ends
 * it. A cube root is `<3>x]`, with the 3 between `<` and `>`.
 *
 * A root inside another has a `.` before each of its signs, and one more for
 * each root around it, so the square root of √x is `>.>x.]]`. When reading, the
 * dots can be missing.
 */
export const radicalsNemeth = defineNemethPiece("radicals", () => ({
  parselets: [radicalParselet],
  writers: {
    radical: defineNemethWriter(radical, (b, write) => [
      {
        kind: "radical",
        index: b.slots.index ? write("index") : undefined,
        radicand: write("radicand"),
      },
    ]),
  },
}));
