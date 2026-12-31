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
 * Lets {@link latex} convert systems of equations, which are several equations
 * that are all true at once. In LaTeX, they're a `cases` environment with one
 * column, such as `\begin{cases}x+y=2\\x-y=0\end{cases}`.
 *
 * It's part of {@link defaultLatex}, so you need it only when you're choosing
 * pieces yourself. A `cases` environment with two columns is a piecewise
 * function, which {@link piecewiseLatex} handles.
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
