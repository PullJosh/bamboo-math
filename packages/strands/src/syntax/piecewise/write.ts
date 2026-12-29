import { bead } from "../../bead-type.js";
import { piecewise } from "../../bead-types.js";
import type { StructsWriter } from "../../write-strand.js";

const separators = { comma: ",", semicolon: ";", space: "space" } as const;

/**
 * A piecewise value as a {@link piecewise} bead, one case on each line, with
 * its `otherwise` last.
 */
export const piecewiseWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "piecewise") return undefined;
    const separator = node.style?.separator;
    return [
      bead(
        piecewise,
        { separator: separator ? separators[separator] : "if" },
        {
          cases: node.cases.map(({ value, condition }) => ({
            value: w.slot(value),
            condition: w.slot(condition),
          })),
          otherwise: node.otherwise ? w.slot(node.otherwise) : null,
        },
      ),
    ];
  },
};
