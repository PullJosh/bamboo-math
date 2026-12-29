import { take, type BrailleReader } from "@bamboo-math/braille";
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
 * Subscripts and superscripts, written `x5n9#b`. One that's more than an item,
 * such as a number or one letter, has grouping indicators: `x9<n"6#a>`.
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
