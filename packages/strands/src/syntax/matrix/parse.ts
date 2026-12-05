import { defineLeafParselet } from "@math-libraries/parse";
import { matrix, type Node } from "@math-libraries/structs";
import { matrix as matrixBead } from "../../bead-types.js";
import { isBead, parseSlot, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads a {@link matrix} bead as a matrix of its
 * entries. When any entry doesn't parse, neither does the matrix, and the
 * entry's issues are reported.
 */
export const matrixParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(matrixBead));
    if (taken === undefined) return undefined;
    const rows = taken.slots.cells.map((cells, row) =>
      cells.map((_, col) =>
        parseSlot(reader, taken, { array: "cells", row, col, slot: "entry" }),
      ),
    );
    const entries = rows.flat();
    if (entries.some((entry) => entry === undefined)) return undefined;
    return matrix(rows as Node[][]);
  },
});
