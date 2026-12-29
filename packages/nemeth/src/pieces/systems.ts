import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, system } from "@bamboo-math/strands";
import { defineNemethPiece, defineNemethWriter } from "../format.js";
import type { NemethParselet } from "../reading.js";
import { parseRows } from "./cases.js";

const systemParselet: NemethParselet = defineLeafParselet({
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
 * `.,(x+y .k #3 .,(x-y .k #1`. If more math follows, a closing brace, `.,)`,
 * says where the last one ends. Equations on lines of their own, each with a
 * closing brace, or with `⣍` between them, read as them too.
 */
export const systemsNemeth = defineNemethPiece("systems", () => ({
  parselets: [systemParselet],
  writers: {
    system: defineNemethWriter(system, (b, write) => [
      {
        kind: "rows",
        rows: b.slots.equations.map((_, item) => [
          write(
            { array: "equations", item, slot: "equation" },
            { beforeRow: true },
          ),
        ]),
        open: ".,(",
        close: ".,)",
        closed: "none",
      },
    ]),
  },
}));
