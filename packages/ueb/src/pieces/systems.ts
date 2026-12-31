import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, system } from "@bamboo-math/strands";
import { defineUebPiece, defineUebWriter } from "../format.js";
import type { UebParselet } from "../reading.js";
import { parseRows } from "./cases.js";

const systemParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    const rows = parseRows(reader);
    if (!rows || rows.some((row) => row.condition ?? row.isOtherwise)) {
      return undefined;
    }
    const equations = rows.map(({ value }) => ({ equation: value }));
    return [bead(system, {}, { equations })];
  },
});

/**
 * Converts systems of equations to and from Unified English Braille (UEB). It's
 * one of the pieces that make up {@link defaultUeb}, which {@link ueb} uses by
 * default, so you only need it if you're choosing the pieces yourself, as in
 * `ueb([symbolsUeb(), systemsUeb()])`.
 *
 * The equations are written on one line, with a large brace before each. The
 * system x + y = 3 and x − y = 1 is `⠠⠸⠣⠭⠐⠖⠽⠐⠶⠼⠉⠀⠠⠸⠣⠭⠐⠤⠽⠐⠶⠼⠁`. In Braille
 * ASCII, which spells each braille cell as a keyboard character, that's
 * `,_<x"6y"7#c ,_<x"-y"7#a`, and `,_<` is the large brace. If more math
 * follows, a closing brace, `,_>`, shows where the last equation ends. Putting
 * the equations on one line is Bamboo's own convention, and may change.
 *
 * It can also read equations that are each on their own line, that each have a
 * closing brace, or that have `⣍` between them.
 */
export const systemsUeb = defineUebPiece("systems", () => ({
  parselets: [systemParselet],
  writers: {
    system: defineUebWriter(system, (b, write) => [
      {
        kind: "rows",
        rows: b.slots.equations.map((_, item) => [
          write(
            { array: "equations", item, slot: "equation" },
            { beforeRow: true },
          ),
        ]),
        open: ",_<",
        close: ",_>",
        closed: "none",
      },
    ]),
  },
}));
