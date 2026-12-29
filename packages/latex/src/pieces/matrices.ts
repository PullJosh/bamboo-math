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
 * Matrix beads, written `\begin{bmatrix}1&2\\3&4\end{bmatrix}`. `matrix` and
 * `pmatrix` read as the same bead, which doesn't keep which brackets it had.
 * Rows of different lengths are a `raggedRows`.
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
