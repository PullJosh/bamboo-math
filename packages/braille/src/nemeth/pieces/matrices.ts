import { areNext, take } from "../../shared/symbols.js";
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
 * Converts matrices to and from Nemeth braille. It's one of the pieces that
 * make up {@link defaultNemeth}, which {@link nemeth} uses by default, so you
 * only need it if you're choosing the pieces yourself, as in
 * `nemeth([symbolsNemeth(), matricesNemeth()])`.
 *
 * A matrix is written on one line, with each row in its own large brackets and
 * a space between entries. The matrix with rows 1 2 and 3 4 is
 * `⠈⠠⠷⠼⠂⠀⠼⠆⠈⠠⠾⠀⠈⠠⠷⠼⠒⠀⠼⠲⠈⠠⠾`. In Braille ASCII, which spells each braille cell
 * as a keyboard character, that's `@,(#1 #2@,) @,(#3 #4@,)`. Putting it all on
 * one line is Bamboo's own convention, and may change.
 *
 * It can also read a matrix with each row on its own line, or with one pair of
 * brackets around all the rows and `⣍` between them.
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
