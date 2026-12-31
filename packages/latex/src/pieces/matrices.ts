import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, matrix } from "@bamboo-math/strands";
import { defineLatexPiece, defineLatexWriter } from "../format.js";
import {
  evenRows,
  isRagged,
  parseEnvironment,
  type LatexParselet,
} from "../reading.js";
import { separated } from "./separated.js";

const matrixParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const names = ["matrix", "pmatrix", "bmatrix"];
    let rows = parseEnvironment(reader, names);
    if (rows === undefined) return undefined;
    if (reader.context.recovering) rows = evenRows(rows, []);
    if (isRagged(rows)) return reader.decline("raggedRows");
    const cells = rows.map((row) => row.map((entry) => ({ entry })));
    return [bead(matrix, {}, { cells })];
  },
});

/**
 * Lets {@link latex} convert matrices, such as
 * `\begin{bmatrix}1&2\\3&4\end{bmatrix}`. It's part of {@link defaultLatex}, so
 * you need it only when you're choosing pieces yourself.
 *
 * It parses the `bmatrix`, `pmatrix` and `matrix` environments. Bamboo doesn't
 * keep which brackets a matrix had, so all three are written back as `bmatrix`.
 * If the rows have different lengths, that's reported as a `raggedRows` issue.
 */
export const matricesLatex = defineLatexPiece("matrices", () => ({
  parselets: [matrixParselet],
  writers: {
    matrix: defineLatexWriter(matrix, (b, write) => [
      "\\begin{bmatrix}",
      separated(
        "\\\\",
        b.slots.cells.map((cells, row) =>
          separated(
            "&",
            cells.map((_, col) =>
              write({ array: "cells", row, col, slot: "entry" }),
            ),
          ),
        ),
      ),
      "\\end{bmatrix}",
    ]),
  },
}));
