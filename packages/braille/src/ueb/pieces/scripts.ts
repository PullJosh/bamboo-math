import { take, type BrailleReader } from "../../shared/symbols.js";
import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, subsup, type Strand } from "@bamboo-math/strands";
import { defineUebPiece, defineUebWriter } from "../format.js";
import type { UebPart } from "../parts.js";
import { parseUebItem, type UebParselet } from "../reading.js";

/**
 * Reads the scripts that are next, at most one of each kind, if any are. It's
 * `undefined` if one of them doesn't end.
 */
export function parseScripts(reader: BrailleReader): Strand | undefined {
  let sub: Strand | null | undefined = null;
  let sup: Strand | null | undefined = null;
  for (;;) {
    if (!sub && take(reader, "5")) sub = parseUebItem(reader);
    else if (!sup && take(reader, "9")) sup = parseUebItem(reader);
    else break;
    if (sub === undefined || sup === undefined) return undefined;
  }
  return sub || sup ? [bead(subsup, {}, { sub, sup })] : [];
}

const scriptParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    const scripts = parseScripts(reader);
    return scripts?.length ? scripts : undefined;
  },
});

/**
 * Converts superscripts and subscripts, such as x² and xₙ, to and from Unified
 * English Braille (UEB). It's one of the pieces that make up
 * {@link defaultUeb}, which {@link ueb} uses by default, so you only need it if
 * you're choosing the pieces yourself, as in
 * `ueb([symbolsUeb(), scriptsUeb()])`.
 *
 * The braille for x² is `⠭⠔⠼⠃`. That's `x9#b` in Braille ASCII, which spells
 * each braille cell as a keyboard character. `9` starts a superscript, `5`
 * starts a subscript, and `#b` is the number 2, so xₙ² is `x5n9#b`.
 *
 * A script applies to one thing, such as a whole number, a letter or a
 * fraction. Anything longer goes between `<` and `>`, so x to the power of n +
 * 1 is `x9<n"6#a>`. Without them, `x9n"6#a` is xⁿ + 1.
 */
export const scriptsUeb = defineUebPiece("scripts", () => ({
  parselets: [scriptParselet],
  writers: {
    subsup: defineUebWriter(subsup, (b, write) => {
      const parts: UebPart[] = [];
      if (b.slots.sub) {
        parts.push({ kind: "script", indicator: "5", contents: write("sub") });
      }
      if (b.slots.sup) {
        parts.push({ kind: "script", indicator: "9", contents: write("sup") });
      }
      return parts;
    }),
  },
}));
