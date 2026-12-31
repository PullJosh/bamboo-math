import { take } from "../../shared/symbols.js";
import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, radical } from "@bamboo-math/strands";
import { defineUebPiece, defineUebWriter } from "../format.js";
import { closes, parseIn, parseUebItem, type UebParselet } from "../reading.js";

const radicalParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    if (!take(reader, "%")) return undefined;
    const index = take(reader, "9") ? parseUebItem(reader) : null;
    if (index === undefined) return undefined;
    const radicand = parseIn(reader, "slot");
    if (!closes(reader, take(reader, "+"))) return undefined;
    return [bead(radical, {}, { index, radicand })];
  },
});

/**
 * Converts square roots and other roots to and from Unified English Braille
 * (UEB). It's one of the pieces that make up {@link defaultUeb}, which
 * {@link ueb} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in `ueb([symbolsUeb(), radicalsUeb()])`.
 *
 * The square root of x is `⠩⠭⠬`. That's `%x+` in Braille ASCII, which spells
 * each braille cell as a keyboard character: `%` starts the root and `+` ends
 * it. A cube root is `%9#cx+`, with the 3 right after the start, written like a
 * superscript.
 */
export const radicalsUeb = defineUebPiece("radicals", () => ({
  parselets: [radicalParselet],
  writers: {
    radical: defineUebWriter(radical, (b, write) => [
      {
        kind: "radical",
        index: b.slots.index ? write("index") : undefined,
        radicand: write("radicand"),
      },
    ]),
  },
}));
