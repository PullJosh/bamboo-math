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
 * System beads, written on one line with a large brace before each equation:
 * `,_<x"6y"7#c ,_<x"-y"7#a`. If more math follows, a closing brace, `,_>`,
 * says where the last one ends. Equations on lines of their own, each with a
 * closing brace, or with `⣍` between them, read as them too.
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
