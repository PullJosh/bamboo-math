import { areNext, take } from "../../shared/symbols.js";
import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, matrix, type Strand } from "@bamboo-math/strands";
import { defineUebPiece, defineUebWriter } from "../format.js";
import { closes, parseIn, type UebParselet } from "../reading.js";

/** Rows in enlarged brackets, each in its own or all in one with `⣍` between. */
const matrixParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    if (!take(reader, ",.<")) return undefined;
    const rows: Strand[][] = [];
    do {
      const row: Strand[] = [];
      take(reader, " ");
      do row.push(parseIn(reader, "entry"));
      while (
        !areNext(reader, " ⣍") &&
        !areNext(reader, " ,.>") &&
        take(reader, " ")
      );
      take(reader, " ");
      rows.push(row);
      if (take(reader, "⣍")) continue;
      if (!closes(reader, take(reader, ",.>"))) return undefined;
      if (!take(reader, " ,.<") && !take(reader, "_ ,.<")) break;
    } while (reader.peek());
    const width = Math.max(...rows.map((row) => row.length));
    const isEven = rows.every((row) => row.length === width);
    if (!closes(reader, isEven)) return undefined;
    const cells = rows.map((row) =>
      Array.from({ length: width }, (_, i) => ({ entry: row[i] ?? [] })),
    );
    return [bead(matrix, {}, { cells })];
  },
});

/**
 * Converts matrices to and from Unified English Braille (UEB). It's one of the
 * pieces that make up {@link defaultUeb}, which {@link ueb} uses by default, so
 * you only need it if you're choosing the pieces yourself, as in
 * `ueb([symbolsUeb(), matricesUeb()])`.
 *
 * A matrix is written on one line, with each row in its own large brackets and
 * a space between entries. The matrix with rows 1 2 and 3 4 is
 * `⠠⠨⠣⠼⠁⠀⠼⠃⠠⠨⠜⠀⠠⠨⠣⠼⠉⠀⠼⠙⠠⠨⠜`. In Braille ASCII, which spells each braille cell
 * as a keyboard character, that's `,.<#a #b,.> ,.<#c #d,.>`. Putting it all on
 * one line is Bamboo's own convention, and may change.
 *
 * It can also read a matrix with each row on its own line, with `_` after each
 * row, or with one pair of brackets around all the rows and `⣍` between them.
 */
export const matricesUeb = defineUebPiece("matrices", () => ({
  parselets: [matrixParselet],
  writers: {
    matrix: defineUebWriter(matrix, (b, write) => [
      {
        kind: "rows",
        rows: b.slots.cells.map((cells, row) =>
          cells.map((_, col) =>
            write(
              { array: "cells", row, col, slot: "entry" },
              { beforeRow: true },
            ),
          ),
        ),
        open: ",.<",
        close: ",.>",
        closed: "each",
      },
    ]),
  },
}));
