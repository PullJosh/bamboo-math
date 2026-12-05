import { bead } from "../../bead-type.js";
import { radical } from "../../bead-types.js";
import type { StructsWriter } from "../../write-strand.js";

/** A root, its index unwritten when it's 2 and not shown. */
export const rootWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "root") return undefined;
    const [radicand, index] = node.args;
    const unwritten =
      !node.style?.showIndex &&
      index?.kind === "rational" &&
      index.numerator === "2" &&
      index.denominator === "1";
    return [
      bead(
        radical,
        {},
        unwritten
          ? { radicand: w.slot(radicand!) }
          : { radicand: w.slot(radicand!), index: w.slot(index!) },
      ),
    ];
  },
};
