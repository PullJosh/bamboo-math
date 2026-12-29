import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, system } from "@bamboo-math/strands";
import { definePlainTextPiece, definePlainTextWriter } from "../format.js";
import { parseCells, type PlainTextParselet } from "../reading.js";
import { casesNext } from "./cases.js";

const systemParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const ranges = casesNext(reader, 1);
    const lines = ranges && parseCells(reader, ranges);
    const equations = lines?.map(([equation]) => ({ equation: equation! }));
    return equations && [bead(system, {}, { equations })];
  },
});

/** System beads, written `{(x+y=1),(x-y=3):}`, with a line in each group. */
export const systemsPlainText = definePlainTextPiece("systems", () => ({
  parselets: [systemParselet],
  writers: {
    system: definePlainTextWriter(system, (b, write) => {
      const lines = b.slots.equations.map(
        (_, item) =>
          `(${write({ array: "equations", item, slot: "equation" }).text})`,
      );
      return { text: `{${lines.join(",")}:}`, closed: true };
    }),
  },
}));
