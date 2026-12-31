import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, matrix } from "@bamboo-math/strands";
import { definePlainTextPiece, definePlainTextWriter } from "../format.js";
import {
  cellsIn,
  parseCells,
  tokenAt,
  type PlainTextParselet,
} from "../reading.js";

/** `[[a,b],[c,d]]` writes a matrix bead. */
const matrixParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const next = reader.peek();
    if (next?.value !== "[" || next.partner === undefined) return undefined;
    if (tokenAt(reader, next.partner)!.value !== "]") return undefined;
    const ranges = cellsIn(reader, "[", "]");
    const rows = ranges && parseCells(reader, ranges);
    if (rows === undefined) return undefined;
    const cells = rows.map((row) => row.map((entry) => ({ entry })));
    return [bead(matrix, {}, { cells })];
  },
});

/**
 * Converts matrices to and from plain text, written as rows of brackets.
 * `[[a,b],[c,d]]` is a matrix with the rows a b and c d. It's one of the pieces
 * that make up {@link defaultPlainText}, which {@link plainText} uses by
 * default, so you only need it if you're choosing the pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), matricesPlainText()])`.
 *
 * Every row needs the same number of entries. If they differ, the text is read
 * as ordinary brackets and commas.
 */
export const matricesPlainText = definePlainTextPiece("matrices", () => ({
  parselets: [matrixParselet],
  writers: {
    matrix: definePlainTextWriter(matrix, (b, write) => {
      const rows = b.slots.cells.map((cells, row) => {
        const entries = cells.map(
          (_, col) => write({ array: "cells", row, col, slot: "entry" }).text,
        );
        return `[${entries.join(",")}]`;
      });
      return { text: `[${rows.join(",")}]`, closed: true };
    }),
  },
}));
