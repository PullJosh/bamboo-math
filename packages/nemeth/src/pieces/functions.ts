import { take } from "@bamboo-math/braille";
import { defineLeafParselet } from "@bamboo-math/parse";
import { chars } from "@bamboo-math/strands";
import { defineNemethPiece, nameAt } from "../format.js";
import {
  parseAttached,
  takeNameSpace,
  valueAt,
  type NemethParselet,
} from "../reading.js";

/** A name, with its scripts and the space after them. */
const nameParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    const found = nameAt(
      (offset) => valueAt(reader, offset),
      reader.context.names,
    );
    if (!found) return undefined;
    take(reader, found.name);
    const beads = [...chars(found.name), ...parseAttached(reader)];
    if (found.isFunction) takeNameSpace(reader);
    return beads;
  },
});

/**
 * The names a format is given, such as `sin`, which read as their letters. The
 * space after a function's name keeps the level of the name, so all of `sin x`
 * is the script of `e^sin x`. It has no writers, since the letters write
 * themselves and the format adds the spaces.
 */
export const functionsNemeth = defineNemethPiece("functions", () => ({
  parselets: [nameParselet],
}));
