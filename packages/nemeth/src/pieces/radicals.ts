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
 * Radical beads, written `>x]`, or `<3>x]` with an index. One inside others
 * has a dot before its indicators for each, as in `>.>x.]]`.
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
