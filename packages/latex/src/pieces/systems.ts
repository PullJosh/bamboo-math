import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, system } from "@bamboo-math/strands";
import { defineLatexPiece, defineLatexWriter } from "../format.js";
import { isRagged, parseEnvironment, type LatexParselet } from "../reading.js";
import { casesColumns } from "./cases.js";
import { separated } from "./separated.js";

const systemParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    if (casesColumns(reader) !== 1) return undefined;
    const rows = parseEnvironment(reader, ["cases"]);
    if (rows === undefined) return undefined;
    if (isRagged(rows)) return reader.decline("raggedRows");
    const equations = rows.map(([equation]) => ({ equation: equation! }));
    return [bead(system, {}, { equations })];
  },
});

/**
 * System beads, written `\begin{cases}x+y=2\\x-y=0\end{cases}`: a `cases`
 * environment with one column.
 */
export const systemsLatex = defineLatexPiece("systems", () => ({
  parselets: [systemParselet],
  writers: {
    system: defineLatexWriter(system, (b, write) => [
      "\\begin{cases}",
      separated(
        "\\\\",
        b.slots.equations.map((_, item) =>
          write({ array: "equations", item, slot: "equation" }),
        ),
      ),
      "\\end{cases}",
    ]),
  },
}));
