import { take } from "../../shared/symbols.js";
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
 * Recognizes function names such as `cos` when it reads Unified English Braille
 * (UEB), so that the spaces around a name are read correctly. It's part of
 * {@link defaultUeb}, which {@link ueb} uses by default, so you only need it if
 * you're choosing the pieces yourself.
 *
 * UEB puts a space between a name and a letter beside it, as in `a cos t`. That
 * matters most in a matrix, where a space usually ends an entry. Since `cos` is
 * known to be a name, `cos t` is read as one entry.
 *
 * It knows only the names you give it, as in
 * `ueb().read(text, { names: { functions: ["cos"] } })`. A math input gives
 * them for you. A name is read as its separate letters, just as if someone had
 * typed them. When writing, the format itself adds the spaces, with or without
 * this piece.
 */
export const functionsUeb = defineUebPiece("functions", () => ({
  parselets: [nameParselet],
}));
