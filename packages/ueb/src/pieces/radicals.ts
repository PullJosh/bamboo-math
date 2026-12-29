import { take } from "@bamboo-math/braille";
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

/** Radical beads, written `%x+`, or `%9#cx+` with an index. */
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
