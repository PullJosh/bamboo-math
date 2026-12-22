import type { Node } from "@bamboo-math/structs";
import { bead } from "../../bead-type.js";
import { matrix } from "../../bead-types.js";
import type { StructsWriteHelpers, StructsWriter } from "../../write-strand.js";

/** A {@link matrix} bead of `rows`, one node in each cell. */
const grid = (rows: readonly (readonly Node[])[], w: StructsWriteHelpers) =>
  bead(
    matrix,
    {},
    {
      cells: rows.map((row) => row.map((entry) => ({ entry: w.slot(entry) }))),
    },
  );

/**
 * A matrix as a {@link matrix} bead. The bead doesn't say which brackets
 * it's drawn in, so round ones its style records are lost.
 */
export const matrixWriter: StructsWriter = {
  write: (node, w) =>
    node.kind === "matrix" ? [grid(node.rows, w)] : undefined,
};

/**
 * A vector as a {@link matrix} bead with one row or one column, since there's
 * no bead for vectors. It reads back as that matrix.
 */
export const vectorWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "vector") return undefined;
    const { entries, orientation } = node;
    return [
      grid(orientation === "row" ? [entries] : entries.map((e) => [e]), w),
    ];
  },
};
