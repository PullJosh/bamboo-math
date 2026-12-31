import { take } from "../../shared/symbols.js";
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
 * Recognizes function names such as `sin` when it reads Nemeth braille, so that
 * the space after a name is read correctly. It's part of {@link defaultNemeth},
 * which {@link nemeth} uses by default, so you only need it if you're choosing
 * the pieces yourself.
 *
 * In `e^sin x`, all of sin x is in the exponent. Elsewhere in Nemeth, a space
 * ends a superscript, so this only works if the letters are known to be a name.
 *
 * It knows only the names you give it, as in
 * `nemeth().read(text, { names: { functions: ["sin"] } })`. A math input gives
 * them for you. A name is read as its separate letters, just as if someone had
 * typed them. When writing, the format itself adds the space after a name, with
 * or without this piece.
 */
export const functionsNemeth = defineNemethPiece("functions", () => ({
  parselets: [nameParselet],
}));
