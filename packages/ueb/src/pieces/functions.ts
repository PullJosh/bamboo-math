import { take } from "@bamboo-math/braille";
import { defineLeafParselet } from "@bamboo-math/parse";
import { chars } from "@bamboo-math/strands";
import { defineUebPiece, nameAt } from "../format.js";
import {
  placeOf,
  takeNameSpace,
  valueAt,
  type UebParselet,
} from "../reading.js";
import { parseScripts } from "./scripts.js";

/** A name, with its scripts and the space after them. */
const nameParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    // An indicator applies only to its first letter.
    if (placeOf(reader) === "item") return undefined;
    const found = nameAt(
      (offset) => valueAt(reader, offset),
      reader.context.names,
    );
    if (!found) return undefined;
    take(reader, found.name);
    const scripts = parseScripts(reader);
    if (!scripts) return undefined;
    if (found.isFunction) takeNameSpace(reader);
    return [...chars(found.name), ...scripts];
  },
});

/**
 * The names a format is given, such as `sin`, which read as their letters. A
 * space keeps them apart from letters beside them, as in `a cos t`. It has no
 * writers, since the letters write themselves and the format adds the spaces.
 */
export const functionsUeb = defineUebPiece("functions", () => ({
  parselets: [nameParselet],
}));
