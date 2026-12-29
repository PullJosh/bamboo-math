import { areNext, take } from "@bamboo-math/braille";
import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, matrix, type Strand } from "@bamboo-math/strands";
import { defineNemethPiece, defineNemethWriter } from "../format.js";
import { closes, parseIn, type NemethParselet } from "../reading.js";

/** Rows in enlarged brackets, each in its own or all in one with `⣍` between. */
const matrixParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    if (!take(reader, "@,(")) return undefined;
    const rows: Strand[][] = [];
    do {
      const row: Strand[] = [];
      take(reader, " ");
      do row.push(parseIn(reader, "entry", ""));
      while (
        !areNext(reader, " ⣍") &&
        !areNext(reader, " @,)") &&
        take(reader, " ")
      );
      take(reader, " ");
      rows.push(row);
      if (take(reader, "⣍")) continue;
      if (!closes(reader, take(reader, "@,)"))) return undefined;
      if (!take(reader, " @,(")) break;
    } while (reader.peek());
    const width = Math.max(...rows.map((row) => row.length));
    if (
      !closes(
        reader,
        rows.every((row) => row.length === width),
      )
    ) {
      return undefined;
    }
    const cells = rows.map((row) =>
      Array.from({ length: width }, (_, i) => ({ entry: row[i] ?? [] })),
    );
    return [bead(matrix, {}, { cells })];
  },
});

/**
 * Matrix beads, written on one line with each row in its own enlarged
 * brackets: `@,(#1 #2@,) @,(#3 #4@,)`. Rows on lines of their own, or in one
 * pair of brackets with `⣍` between them, read as them too.
 */
export const matricesNemeth = defineNemethPiece("matrices", () => ({
  parselets: [matrixParselet],
  writers: {
    matrix: defineNemethWriter(matrix, (b, write) => [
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
        open: "@,(",
        close: "@,)",
        closed: "each",
      },
    ]),
  },
}));
